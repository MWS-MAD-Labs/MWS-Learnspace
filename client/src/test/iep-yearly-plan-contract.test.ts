import { describe, expect, it } from "vitest";
import { LIMITS } from "#lib/constants/limits.ts";
import { planName } from "#lib/utils/iep.ts";
import { iepDesignResponseSchema, iepPlanListResponseSchema, type IepPlanItem } from "#lib/validation/iep.ts";
import { iepDesign, iepPlanInfo } from "./iep-fixtures.ts";

// A plan of the school year as the server sends it: 44 weeks from 1 July to 19 June, so its days and its weeks are far more than a month holds.
const YEAR = { period_start: "2026-07-01", period_end: "2027-06-19", weeks: 44, month: "2026-07", week_number: 1, days: 353, closing: ["MONTH" as const] };
const unit = (index: number) => ({ week_starting: new Date(Date.UTC(2026, 6, 6 + index * 7)).toISOString().slice(0, 10), week_number: (index % 4) + 1, evidence_state: "NOT_STARTED" as const, report: null });
const yearItem = (): IepPlanItem => ({ ...iepPlanInfo(YEAR), plan_status: "DRAFT", goal_count: 0, evidence_state: "NOT_STARTED", report: null, units: Array.from({ length: 44 }, (_, index) => unit(index)) }) as IepPlanItem;

describe("the plan of a school year, as the client reads it", () => {
  it("is taken in the list of plans of a student: 44 weeks and 353 days are within the limits of a plan", () => {
    const parsed = iepPlanListResponseSchema.safeParse({ data: { items: [yearItem()] } });
    expect(parsed.success).toBe(true);
    expect(LIMITS.IEP_PLAN_UNITS_MAX).toBeGreaterThanOrEqual(44);
    expect(LIMITS.IEP_PLAN_DAYS_MAX).toBeGreaterThanOrEqual(353);
  });

  it("is taken in the design of the plan", () => {
    expect(iepDesignResponseSchema.safeParse({ data: iepDesign({ plan: iepPlanInfo(YEAR) }) }).success).toBe(true);
  });

  it("is named by its dates, and a plan of a month by its month", () => {
    expect(planName(iepPlanInfo(YEAR))).toBe("1 Jul to 19 Jun");
    expect(planName(iepPlanInfo())).toBe("November 2026");
  });
});
