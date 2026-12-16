import { describe, expect, it } from "vitest";
import { NarrativeStatus } from "#lib/constants/class-narrative.ts";
import { ReportView } from "#lib/constants/class-report.ts";
import { classNarrativeRoute, withReportView } from "#lib/constants/routes.ts";
import { keepView, narrativeStanding, reportViewOf } from "#lib/utils/report-view.ts";
import { classNarrativeResponseSchema } from "#lib/validation/class-narrative.ts";

describe("the look of a report tab", () => {
  it("opens the narrative until it is approved, and the report once it is", () => {
    expect(reportViewOf(null, NarrativeStatus.DRAFT)).toBe(ReportView.NARRATIVE);
    expect(reportViewOf(null, NarrativeStatus.EDITOR_REVIEW)).toBe(ReportView.NARRATIVE);
    expect(reportViewOf(null, undefined)).toBe(ReportView.NARRATIVE);
    expect(reportViewOf(null, NarrativeStatus.APPROVED)).toBe(ReportView.REPORT);
  });

  it("keeps the look the address asks for, and ignores one it does not know", () => {
    expect(reportViewOf("report", NarrativeStatus.DRAFT)).toBe(ReportView.REPORT);
    expect(reportViewOf("narrative", NarrativeStatus.APPROVED)).toBe(ReportView.NARRATIVE);
    expect(reportViewOf("other", NarrativeStatus.APPROVED)).toBe(ReportView.REPORT);
  });

  it("writes the narrative in the tab of its report", () => {
    expect(classNarrativeRoute("abc", { month: "2026-12", section: "s1" })).toBe("/classes/abc/monthly-report?month=2026-12&section=s1&view=narrative");
    expect(classNarrativeRoute("abc", { kind: "MID_SEMESTER", semester: "sem" })).toBe("/classes/abc/mid-semester?semester=sem&view=narrative");
    expect(classNarrativeRoute("abc", { kind: "SEMESTER", semester: "sem" })).toBe("/classes/abc/semester?semester=sem&view=narrative");
  });

  it("drops the section in the Report look, and keeps the look across periods only when it was asked for", () => {
    expect(withReportView("/classes/abc/monthly-report?month=2026-12&section=s1&view=narrative", ReportView.REPORT)).toBe("/classes/abc/monthly-report?month=2026-12&view=report");
    expect(keepView("/classes/abc/monthly-report?month=2026-11", null, ReportView.NARRATIVE)).toBe("/classes/abc/monthly-report?month=2026-11");
    expect(keepView("/classes/abc/monthly-report?month=2026-11", "report", ReportView.REPORT)).toBe("/classes/abc/monthly-report?month=2026-11&view=report");
  });

  it("says where the narrative stands in the Narrative look", () => {
    expect(narrativeStanding(null)).toBeNull();
  });
});

describe("a reviewer who teaches the class", () => {
  const body = (extra: object) => ({ data: { status: NarrativeStatus.EDITOR_REVIEW, version: 2, subjects: [], can_decide: false, ...extra } });

  it("is told by the server, and nobody else is", () => {
    expect(classNarrativeResponseSchema.parse(body({ teaches_class: true })).data.teaches_class).toBe(true);
    expect(classNarrativeResponseSchema.parse(body({})).data.teaches_class).toBe(false);
  });
});
