import { describe, expect, it } from "vitest";
import { MtssInterventionStatus, MtssProgressMode, MtssSignal, MtssSkipReason, MtssWeeklyFocus } from "#lib/constants/mtss.ts";
import { chartData, chartSummary, hasProgress } from "#lib/utils/mtss-chart.ts";
import { canAddCheckIn, checkInButtonLabel, defaultCheckInDate, lateNote, checkInBody, checkInDateRange, checkInErrors, checkInValueLabel, emptyCheckInForm, formFromCheckIn, type CheckInForm } from "#lib/utils/mtss-check-in.ts";
import { SECOND_CHECK_IN_ID, checkIn, intervention, levelGoal } from "./intervention-fixtures.ts";

const TODAY = "2026-11-16";
const number = intervention({ started_on: "2026-11-02", review_on: "2026-12-14" });
const level = intervention({
  started_on: "2026-11-02",
  review_on: "2026-12-14",
  goal: { template_id: levelGoal().id, title: "Self-Regulation", mode: MtssProgressMode.QUALITATIVE, unit: null, direction: null },
  baseline: { value: null, signal: MtssSignal.EMERGING },
  target_value: null,
  progress: { baseline: MtssSignal.EMERGING, latest: MtssSignal.DEVELOPING, target: null, unit: null, direction: null },
});
const done = (over: Partial<CheckInForm> = {}): CheckInForm => ({ ...emptyCheckInForm(TODAY), performed: true, value: "50", weekly_focus: MtssWeeklyFocus.CONTINUE, ...over });
const keys = (form: CheckInForm, on = number, editing = false) => Object.keys(checkInErrors(form, on, TODAY, editing)).sort();

describe("the days a check-in may be written for", () => {
  it("runs from the start of the intervention, and from a week back when it began earlier, up to today", () => {
    expect(checkInDateRange("2026-11-02", TODAY)).toEqual({ min: "2026-11-09", max: TODAY });
    expect(checkInDateRange("2026-11-14", TODAY)).toEqual({ min: "2026-11-14", max: TODAY });
  });
});

describe("what is wrong with a check-in", () => {
  it("asks first what happened", () => {
    expect(keys(emptyCheckInForm(TODAY))).toEqual(["result"]);
  });

  it("wants a number for a number goal and a focus when the session happened, and nothing else", () => {
    expect(keys(done())).toEqual([]);
    expect(keys(done({ value: "" }))).toEqual(["value"]);
    expect(keys(done({ value: "abc" }))).toEqual(["value"]);
    expect(keys(done({ weekly_focus: null }))).toEqual(["focus"]);
    expect(keys(done({ value: "", weekly_focus: null }))).toEqual(["focus", "value"]);
  });

  it("wants a level instead of a number for an observation goal", () => {
    expect(keys(done({ value: "", signal: MtssSignal.DEVELOPING }), level)).toEqual([]);
    expect(keys(done({ value: "" }), level)).toEqual(["signal"]);
  });

  it("wants a reason for a session that was skipped, and no value or focus", () => {
    expect(keys({ ...emptyCheckInForm(TODAY), performed: false })).toEqual(["reason"]);
    expect(keys({ ...emptyCheckInForm(TODAY), performed: false, skip_reason: MtssSkipReason.STUDENT_ABSENT })).toEqual([]);
  });

  it("keeps the day inside the range, except when a check-in is changed, for which the day does not change", () => {
    expect(keys(done({ date: "2026-11-08" }))).toEqual(["date"]);
    expect(keys(done({ date: "2026-11-17" }))).toEqual(["date"]);
    expect(keys(done({ date: "2026-13-40" }))).toEqual(["date"]);
    expect(keys(done({ date: "2026-11-09" }))).toEqual([]);
    expect(keys(done({ date: "2026-10-01" }), number, true)).toEqual([]);
  });
});

describe("the request of a check-in", () => {
  it("sends a number with a focus for a number goal and nothing that belongs to a skipped session", () => {
    expect(checkInBody(done({ note: " Good day " }), number)).toEqual({ date: TODAY, performed: true, skip_reason: null, value: 50, signal: null, note: "Good day", weekly_focus: "CONTINUE" });
    expect(checkInBody({ ...done({ value: "7", note: "" }), performed: false, skip_reason: MtssSkipReason.SCHOOL_HOLIDAY }, number)).toEqual({ date: TODAY, performed: false, skip_reason: "SCHOOL_HOLIDAY", value: null, signal: null, note: null, weekly_focus: null });
  });

  it("sends a level and no number for an observation goal, and nothing before a result is chosen", () => {
    expect(checkInBody(done({ value: "", signal: MtssSignal.CONSISTENT }), level)).toMatchObject({ value: null, signal: "CONSISTENT" });
    expect(checkInBody(emptyCheckInForm(TODAY), number)).toBeNull();
  });

  it("opens a check-in that is changed as it was written", () => {
    expect(formFromCheckIn(checkIn())).toEqual({ date: "2026-11-09", performed: true, skip_reason: null, value: "45", signal: null, weekly_focus: "CONTINUE", note: "Read two pages without help." });
  });
});

describe("what the table says a check-in measured", () => {
  it("says the number with its unit, the level, and nothing for a skipped session", () => {
    expect(checkInValueLabel(checkIn(), number)).toBe("45 words per minute");
    expect(checkInValueLabel(checkIn({ value: null, signal: MtssSignal.EMERGING }), level)).toBe("Emerging");
    expect(checkInValueLabel(checkIn({ performed: false, value: null }), number)).toBe("");
  });
});

describe("the progress chart", () => {
  const checks = [checkIn({ date: "2026-11-09", value: 45 }), checkIn({ id: SECOND_CHECK_IN_ID, date: "2026-11-16", value: 52 }), checkIn({ id: "c3", date: "2026-11-12", performed: false, value: null, skip_reason: MtssSkipReason.STUDENT_ABSENT })];

  it("draws the check-ins that happened in order of day, the baseline at the start and the target as a line", () => {
    const data = chartData(number, checks);

    expect(data.points.map((point) => point.date)).toEqual(["2026-11-09", "2026-11-16"]);
    expect(data.points[0]!.x).toBeLessThan(data.points[1]!.x);
    expect(data.points[0]!.y).toBeLessThan(data.points[1]!.y);
    expect(data.baseline).toMatchObject({ x: 0 });
    expect(data.target).toBeGreaterThan(data.points[1]!.y);
    expect(data.baseline!.y).toBeLessThan(data.points[0]!.y);
  });

  it("orders the points by day whatever order the check-ins come in", () => {
    const data = chartData(number, [checkIn({ id: SECOND_CHECK_IN_ID, date: "2026-11-16", value: 52 }), checkIn({ date: "2026-11-09", value: 45 })]);

    expect(data.points.map((point) => point.date)).toEqual(["2026-11-09", "2026-11-16"]);
  });

  it("draws one tick, not three alike, when every value is the same", () => {
    const flat = intervention({ started_on: "2026-11-02", review_on: "2026-12-14", baseline: { value: null, signal: null }, target_value: null });
    const data = chartData(flat, [checkIn({ date: "2026-11-09", value: 45 })]);

    expect(data.ticks.map((tick) => tick.label)).toEqual(["45"]);
    expect(new Set(data.ticks.map((tick) => tick.y)).size).toBe(data.ticks.length);
    expect(data.baseline).toBeNull();
    expect(data.target).toBeNull();
  });

  it("puts every point between the lowest and the highest of the picture", () => {
    const data = chartData(number, checks);

    for (const value of [...data.points.map((point) => point.y), data.baseline!.y, data.target!]) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(1);
    }
  });

  it("draws levels at the three heights of an observation goal", () => {
    const data = chartData(level, [checkIn({ date: "2026-11-09", value: null, signal: MtssSignal.DEVELOPING }), checkIn({ id: SECOND_CHECK_IN_ID, date: "2026-11-16", value: null, signal: MtssSignal.CONSISTENT })]);

    expect(data.ticks.map((tick) => tick.label)).toEqual(["Emerging", "Developing", "Consistent"]);
    expect(data.points.map((point) => point.y)).toEqual([0.5, 1]);
    expect(data.baseline!.y).toBe(0);
    expect(data.target).toBeNull();
  });

  it("knows whether there is anything to draw, and says it in words", () => {
    expect(hasProgress([])).toBe(false);
    expect(hasProgress([checkIn({ performed: false, value: null })])).toBe(false);
    expect(hasProgress(checks)).toBe(true);
    expect(chartSummary(number)).toBe("Baseline 40 words per minute, latest 52 words per minute, target 60 words per minute");
  });
});

describe("when a check-in can be added", () => {
  const due = (day: string | null, over = {}) => intervention({ started_on: "2026-11-02", next_check_in_due: day, ...over });

  it("is when the next one is due or late, and not before", () => {
    expect(canAddCheckIn(due("2026-11-17"), TODAY)).toBe(false);
    expect(canAddCheckIn(due(TODAY), TODAY)).toBe(true);
    expect(canAddCheckIn(due("2026-11-10"), TODAY)).toBe(true);
  });

  it("is not when the person may not, nothing is due, or the intervention does not run", () => {
    expect(canAddCheckIn(due(TODAY, { can_check_in: false }), TODAY)).toBe(false);
    expect(canAddCheckIn(due(null), TODAY)).toBe(false);
    expect(canAddCheckIn(due(TODAY, { status: MtssInterventionStatus.PAUSED }), TODAY)).toBe(false);
  });

  it("opens on the day it was due, and on the first day that may still be written when that is further back", () => {
    expect(defaultCheckInDate(due(TODAY), TODAY)).toBe(TODAY);
    expect(defaultCheckInDate(due("2026-11-13"), TODAY)).toBe("2026-11-13");
    expect(defaultCheckInDate(due("2026-11-03"), TODAY)).toBe("2026-11-09");
    expect(defaultCheckInDate(due("2026-11-01", { started_on: "2026-11-14" }), TODAY)).toBe("2026-11-14");
    expect(defaultCheckInDate(due(null), TODAY)).toBe(TODAY);
  });

  it("says nothing of lateness on time, the day it was due when late, and the limit when it was too long ago", () => {
    expect(lateNote(due(TODAY), TODAY)).toBeNull();
    expect(lateNote(due("2026-11-20"), TODAY)).toBeNull();
    expect(lateNote(due("2026-11-13"), TODAY)).toBe("This check-in was due on 13 Nov.");
    expect(lateNote(due("2026-11-03"), TODAY)).toBe("Check-ins can be written for the last 7 days only.");
    expect(lateNote(due(null), TODAY)).toBeNull();
  });

  it("names the button Check-In when it can be used, and counts the days to it while it waits", () => {
    expect(checkInButtonLabel(due(TODAY), TODAY)).toBe("Check-In");
    expect(checkInButtonLabel(due("2026-11-10"), TODAY)).toBe("Check-In");
    expect(checkInButtonLabel(due("2026-11-17"), TODAY)).toBe("Check-In in 1 day");
    expect(checkInButtonLabel(due("2026-11-30"), TODAY)).toBe("Check-In in 14 days");
    expect(checkInButtonLabel(due(null), TODAY)).toBe("Check-In");
  });

  it("refuses a day that already has a check-in, but not when a check-in is changed", () => {
    const form = { ...emptyCheckInForm(TODAY), performed: false, skip_reason: MtssSkipReason.SCHOOL_HOLIDAY, date: "2026-11-13" };

    expect(Object.keys(checkInErrors(form, number, TODAY, false, ["2026-11-13"]))).toEqual(["date"]);
    expect(Object.keys(checkInErrors(form, number, TODAY, false, ["2026-11-12"]))).toEqual([]);
    expect(Object.keys(checkInErrors(form, number, TODAY, true, ["2026-11-13"]))).toEqual([]);
  });
});
