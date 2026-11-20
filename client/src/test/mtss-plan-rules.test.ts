import { describe, expect, it } from "vitest";
import { MtssChangeAction, MtssFrequency, MtssInterventionStatus, PlanStatus } from "#lib/constants/mtss.ts";
import { FREQUENCY_DAYS, GOAL_MET_CHECK_INS, checkInPlan, historyLine } from "#lib/utils/mtss-plan.ts";
import { SECOND_CHECK_IN_ID, checkIn, intervention } from "./intervention-fixtures.ts";

const running = (over = {}) => intervention({ started_on: "2026-11-02", review_on: "2026-12-14", frequency: MtssFrequency.WEEKLY, ...over });
const shape = (plan: ReturnType<typeof checkInPlan>) => plan.rows.map((row) => [row.due, row.status]);

describe("what the server counts, as the screen counts it", () => {
  it("spaces check-ins by the days of each frequency and asks the check-ins of each tier for Goal Met", () => {
    expect(FREQUENCY_DAYS).toEqual({ BIWEEKLY: 14, WEEKLY: 7, TWICE_WEEKLY: 4, DAILY: 1 });
    expect(GOAL_MET_CHECK_INS).toEqual({ TIER_1: 1, TIER_2: 3, TIER_3: 4 });
  });
});

describe("the check-ins as a plan", () => {
  it("starts with the first check-in due one frequency after the start, the next few to come, and how many are left", () => {
    const plan = checkInPlan(running(), [], "2026-11-05");

    expect(shape(plan)).toEqual([["2026-11-09", PlanStatus.UPCOMING], ["2026-11-16", PlanStatus.UPCOMING], ["2026-11-23", PlanStatus.UPCOMING]]);
    expect(plan.more).toBe(3);
  });

  it("marks the first one to come due today, and overdue when its day has passed, and no other", () => {
    expect(shape(checkInPlan(running(), [], "2026-11-09")).map((row) => row[1])).toEqual([PlanStatus.DUE, PlanStatus.UPCOMING, PlanStatus.UPCOMING]);
    expect(shape(checkInPlan(running(), [], "2026-11-12")).map((row) => row[1])).toEqual([PlanStatus.OVERDUE, PlanStatus.UPCOMING, PlanStatus.UPCOMING]);
  });

  it("puts each check-in beside the day it was due, and moves the next one a frequency after the last, so a late one moves it", () => {
    const plan = checkInPlan(running(), [checkIn({ date: "2026-11-12" })], "2026-11-13");

    expect(shape(plan).slice(0, 3)).toEqual([["2026-11-09", PlanStatus.DONE], ["2026-11-19", PlanStatus.UPCOMING], ["2026-11-26", PlanStatus.UPCOMING]]);
    expect(plan.rows[0]!.checkIn?.date).toBe("2026-11-12");
  });

  it("tells a session that was skipped from one that was done, and orders them by the day they were written", () => {
    const plan = checkInPlan(running(), [checkIn({ id: SECOND_CHECK_IN_ID, date: "2026-11-16", performed: false }), checkIn({ date: "2026-11-09" })], "2026-11-17");

    expect(shape(plan).slice(0, 2)).toEqual([["2026-11-09", PlanStatus.DONE], ["2026-11-16", PlanStatus.SKIPPED]]);
  });

  it("stops at the review day, and has none to come when there is no room before it", () => {
    expect(checkInPlan(running({ review_on: "2026-11-09" }), [], "2026-11-02").rows.map((row) => row.due)).toEqual(["2026-11-09"]);
    expect(checkInPlan(running({ review_on: "2026-11-05" }), [], "2026-11-02")).toEqual({ rows: [], more: 0 });
  });

  it("counts the next check-in from the day it was resumed when that is after the last check-in, and from the last when it is not", () => {
    const resumed = running({ resumed_on: "2026-11-23" });

    expect(shape(checkInPlan(resumed, [checkIn({ date: "2026-11-09" })], "2026-11-24")).slice(1, 3)).toEqual([["2026-11-30", PlanStatus.UPCOMING], ["2026-12-07", PlanStatus.UPCOMING]]);
    expect(shape(checkInPlan(resumed, [checkIn({ date: "2026-11-25" })], "2026-11-26")).slice(1, 2)).toEqual([["2026-12-02", PlanStatus.UPCOMING]]);
    expect(shape(checkInPlan(resumed, [], "2026-11-24"))[0]).toEqual(["2026-11-30", PlanStatus.UPCOMING]);
  });

  it("has no check-ins to come for an intervention that is paused or has ended", () => {
    for (const status of [MtssInterventionStatus.PAUSED, MtssInterventionStatus.COMPLETED]) {
      const plan = checkInPlan(running({ status }), [checkIn({ date: "2026-11-09" })], "2026-11-16");

      expect(shape(plan)).toEqual([["2026-11-09", PlanStatus.DONE]]);
      expect(plan.more).toBe(0);
    }
  });

  it("counts a daily intervention by the day, and shows only the next few", () => {
    const plan = checkInPlan(running({ frequency: MtssFrequency.DAILY, review_on: "2026-11-12" }), [], "2026-11-02");

    expect(plan.rows.map((row) => row.due)).toEqual(["2026-11-03", "2026-11-04", "2026-11-05"]);
    expect(plan.more).toBe(7);
  });
});

describe("one change of the plan as a line", () => {
  it("says what was done, with the reason or the result that came with it", () => {
    expect(historyLine(MtssChangeAction.STARTED, null)).toBe("Started");
    expect(historyLine(MtssChangeAction.EDITED, null)).toBe("Plan changed");
    expect(historyLine(MtssChangeAction.PAUSED, "SCHOOL_BREAK")).toBe("Paused: School break");
    expect(historyLine(MtssChangeAction.RESUMED, null)).toBe("Resumed");
    expect(historyLine(MtssChangeAction.ENDED, "GOAL_MET")).toBe("Ended: Goal met");
    expect(historyLine(MtssChangeAction.OWNER_CHANGED, "Dewi Sari")).toBe("Owner changed to Dewi Sari");
  });

  it("does not fail on a reason it does not know, or on none", () => {
    expect(historyLine(MtssChangeAction.PAUSED, "SOMETHING_NEW")).toBe("Paused");
    expect(historyLine(MtssChangeAction.ENDED, null)).toBe("Ended");
    expect(historyLine(MtssChangeAction.OWNER_CHANGED, null)).toBe("Owner changed");
  });

  it("leaves the check-ins out, since they have their own table", () => {
    expect(historyLine(MtssChangeAction.CHECK_IN_RECORDED, null)).toBeNull();
    expect(historyLine(MtssChangeAction.CHECK_IN_EDITED, null)).toBeNull();
  });
});

