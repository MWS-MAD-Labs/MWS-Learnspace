import { describe, expect, it } from "vitest";
import { IepReportType } from "#lib/constants/iep.ts";
import { monthRows } from "#lib/utils/iep-running.ts";
import { PLAN_ID } from "./iep-fixtures.ts";
import { reportItem } from "./iep-report-fixtures.ts";

const weekly = reportItem({ plan_id: PLAN_ID, period_start: "2026-11-09", period_end: "2026-11-15" });
const monthly = reportItem({ id: "c4d10000-0000-4000-8000-0000000000b1", plan_id: null, report_type: IepReportType.MONTHLY, period_start: "2026-11-01", period_end: "2026-11-30" });
const october = reportItem({ id: "c4d10000-0000-4000-8000-0000000000b2", plan_id: null, report_type: IepReportType.MONTHLY, period_start: "2026-10-01", period_end: "2026-10-31" });

describe("the months of the school year", () => {
  it("lists the months of the school year with the monthly report each has, none where there is none", () => {
    const calendar = [{ month: "2026-11" }, { month: "2026-10" }, { month: "2026-10" }, { month: "2026-09" }];

    expect(monthRows(calendar, [monthly, october, weekly]).map((row) => [row.label, row.item?.id ?? null])).toEqual([
      ["September 2026", null],
      ["October 2026", october.id],
      ["November 2026", monthly.id],
    ]);
  });

  it("leaves out the months still to come that have no report, and keeps one that has", () => {
    const calendar = [{ month: "2026-09" }, { month: "2026-10" }, { month: "2026-11" }, { month: "2026-12" }];

    expect(monthRows(calendar, [], "2026-10-15").map((row) => row.label)).toEqual(["September 2026", "October 2026"]);
    expect(monthRows(calendar, [{ ...monthly, period_start: "2026-12-01" }], "2026-10-15").map((row) => row.label)).toEqual(["September 2026", "October 2026", "December 2026"]);
  });
});
