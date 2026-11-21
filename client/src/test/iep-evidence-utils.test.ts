import { describe, expect, it } from "vitest";
import { IepEvidenceState } from "#lib/constants/iep.ts";
import { BadgeTone } from "#lib/constants/ui.ts";
import {
  EVIDENCE_STATE_TONE,
  SCORES,
  canAchieve,
  evidenceSummary,
  emptyEntryForm,
  entryErrors,
  entryFormsOf,
  formsHaveErrors,
  includedGoalIds,
  mondayOf,
  toEntryBodies,
  weekLabel,
  weekName,
  currentWeekItem,
  weekEnd,
  weekNotStarted,
  weekOfMonth,
  weekStart,
  setWeekCalendar,
  planWeekOptions,
  startingWeek,
  weekReportTitle,
  weekShortLabel,
  weekWithNote,
} from "#lib/utils/iep-evidence.ts";
import { ENTRY_ID, LAST_WEEK, THIS_WEEK, SECOND_GOAL_ID, evidenceEntry, evidenceGoal, evidenceWeek } from "./iep-evidence-fixtures.ts";
import { GOAL_ID } from "./iep-fixtures.ts";

const filled = () => ({ ...emptyEntryForm(evidenceGoal()), included: true, score: "3", response_outcome: "Went well", strengths: "Eager", support_needs: "A prompt", home_school_connection: "Practise at home" });

describe("weeks", () => {
  it("finds the Monday of any day, a Sunday included", () => {
    expect(mondayOf("2026-11-05")).toBe(THIS_WEEK);
    expect(mondayOf("2026-11-02")).toBe(THIS_WEEK);
    expect(mondayOf("2026-11-08")).toBe(THIS_WEEK);
  });

  it("names a week from the calendar of the school: four a month, the last one to the end of the month", () => {
    setWeekCalendar([
      { month: "2026-11", week_number: 3, start_date: "2026-11-16", end_date: "2026-11-22" },
      { month: "2026-11", week_number: 4, start_date: "2026-11-23", end_date: "2026-11-30" },
      { month: "2026-12", week_number: 1, start_date: "2026-12-01", end_date: "2026-12-13" },
    ]);
    try {
      expect(weekLabel("2026-11-23")).toBe("Week 4, November 2026 (23 Nov to 30 Nov)");
      expect(weekShortLabel("2026-12-01")).toBe("Week 1, Dec");
      expect(weekLabel("2026-11-27")).toBe("Week 4, November 2026 (23 Nov to 30 Nov)");
      expect(weekStart("2026-11-27")).toBe("2026-11-23");
      expect(weekEnd("2026-12-01")).toBe("2026-12-13");
      expect(currentWeekItem([{ week_starting: "2026-11-23" }], "2026-11-30")).toEqual({ week_starting: "2026-11-23" });
      expect(currentWeekItem([{ week_starting: "2026-11-23" }], "2026-12-01")).toBeNull();
    } finally {
      setWeekCalendar([]);
    }
  });

  it("holds a week back until it starts", () => {
    expect(weekNotStarted("2026-11-23", "2026-11-22")).toBe(true);
    expect(weekNotStarted("2026-11-23", "2026-11-23")).toBe(false);
  });

  it("names a week by its place in the month of its Monday, with the days beside it", () => {
    expect(weekLabel(THIS_WEEK)).toBe("Week 1, November 2026 (2 Nov to 8 Nov)");
    expect(weekLabel("2026-11-09")).toBe("Week 2, November 2026 (9 Nov to 15 Nov)");
    // Before the calendar is known a month has four weeks at most.
    expect(weekLabel("2026-11-30")).toBe("Week 4, November 2026 (30 Nov to 6 Dec)");
    expect(weekLabel("2026-08-31")).toBe("Week 4, August 2026 (31 Aug to 6 Sept)");
    expect(weekLabel("2026-09-07")).toBe("Week 1, September 2026 (7 Sept to 13 Sept)");
    expect(weekName("2026-10-26")).toBe("Week 4, October 2026");
    expect(weekShortLabel("2026-10-26")).toBe("Week 4, Oct");
    expect(weekShortLabel("2026-09-07")).toBe("Week 1, Sept");
    expect(weekWithNote("2026-09-07", "Draft")).toBe("Week 1, Sept (Draft)");
    expect(weekWithNote("2026-09-07", "School holiday, Break", true)).toBe("Week 1, September 2026 (7 Sept to 13 Sept), School holiday, Break");
    expect(weekReportTitle("2026-11-09")).toBe("Report for Week 2, Nov");
    expect(weekOfMonth("2026-10-05")).toBe(1);
    expect(weekOfMonth("2026-10-12")).toBe(2);
  });

  it("offers the weeks of the plan, first to last", () => {
    const options = planWeekOptions(["2026-10-19", LAST_WEEK, THIS_WEEK]);
    expect(options.map((option) => option.value)).toEqual(["2026-10-19", LAST_WEEK, THIS_WEEK]);
    expect(options[2]!.label).toBe("Week 1, Nov");
  });

  it("says in the label of a week that has no school", () => {
    const options = planWeekOptions([LAST_WEEK, THIS_WEEK], [LAST_WEEK]);
    expect(options.map((option) => option.label)).toEqual(["Week 4, Oct (No school)", "Week 1, Nov"]);
  });

  it("opens this week when the plan has it, else the last week that started, else the first", () => {
    expect(startingWeek([LAST_WEEK, THIS_WEEK], "2026-11-05")).toBe(THIS_WEEK);
    expect(startingWeek(["2026-10-12", LAST_WEEK], "2026-11-05")).toBe(LAST_WEEK);
    expect(startingWeek(["2026-12-07", "2026-12-14"], "2026-11-05")).toBe("2026-12-07");
  });
});

describe("the form of a goal", () => {
  it("starts blank, with the goal's own strategy to start from", () => {
    expect(emptyEntryForm(evidenceGoal())).toMatchObject({ included: false, score: "", achieved: false, strategy_support: "Picture cards at the door", response_outcome: "" });
  });

  it("fills only the goals the caller may write in this week, from the saved entry", () => {
    const week = evidenceWeek({
      goals: [evidenceGoal(), evidenceGoal({ id: SECOND_GOAL_ID, can_write: false })],
      entries: [evidenceEntry({ id: ENTRY_ID, score: 5, achievement_confirmed: true })],
    });

    const forms = entryFormsOf(week);

    expect(Object.keys(forms)).toEqual([GOAL_ID]);
    expect(forms[GOAL_ID]).toMatchObject({ included: true, score: "5", achieved: true });
  });

  it("keeps the optional texts empty rather than null", () => {
    expect(entryFormsOf(evidenceWeek({ entries: [evidenceEntry()] }))[GOAL_ID]).toMatchObject({ activity: "", setting: "", frequency: "" });
  });

  it("allows an achievement only from a score of 4", () => {
    expect(SCORES).toEqual(["1", "2", "3", "4", "5"]);
    expect([canAchieve(""), canAchieve("3"), canAchieve("4"), canAchieve("5")]).toEqual([false, false, true, true]);
  });
});

describe("validation", () => {
  it("accepts a filled form", () => {
    expect(entryErrors(filled())).toEqual({});
  });

  it("asks for a score and each text, blank ones included", () => {
    const errors = entryErrors({ ...filled(), score: "", strategy_support: "  ", response_outcome: "", strengths: " ", support_needs: "", home_school_connection: "" });
    expect(Object.keys(errors).sort()).toEqual(["home_school_connection", "response_outcome", "score", "strategy_support", "strengths", "support_needs"]);
  });

  it("refuses a text beyond its limit and a score outside 1 to 5", () => {
    expect(entryErrors({ ...filled(), response_outcome: "x".repeat(4001) }).response_outcome).toBeDefined();
    expect(entryErrors({ ...filled(), strengths: "x".repeat(2001) }).strengths).toBeDefined();
    expect(entryErrors({ ...filled(), score: "6" }).score).toBeDefined();
    expect(entryErrors({ ...filled(), score: "0" }).score).toBeDefined();
  });

  it("only looks at the goals that are included", () => {
    expect(formsHaveErrors({ a: { ...emptyEntryForm(evidenceGoal()), included: false } })).toBe(false);
    expect(formsHaveErrors({ a: { ...emptyEntryForm(evidenceGoal()), included: true } })).toBe(true);
    expect(includedGoalIds({ a: filled(), b: { ...filled(), included: false } })).toEqual(["a"]);
  });
});

describe("the body of a week", () => {
  it("sends the included goals with the version they were read at, trimmed, with empty optional texts as null", () => {
    const goal = evidenceGoal({ lifecycle_version: 3 });
    const forms = { [GOAL_ID]: { ...filled(), response_outcome: "  Went well  ", activity: " Circle time ", setting: "  " } };

    expect(toEntryBodies(forms, [goal])).toEqual([
      {
        goal_id: GOAL_ID,
        expected_goal_lifecycle_version: 3,
        score: 3,
        achievement_confirmed: false,
        strategy_support: "Picture cards at the door",
        response_outcome: "Went well",
        strengths: "Eager",
        support_needs: "A prompt",
        home_school_connection: "Practise at home",
        activity: "Circle time",
        setting: null,
        frequency: null,
      },
    ]);
  });

  it("leaves out a goal that is not included, and never sends an achievement below a score of 4", () => {
    const goals = [evidenceGoal(), evidenceGoal({ id: SECOND_GOAL_ID })];
    const forms = { [GOAL_ID]: { ...filled(), achieved: true, score: "3" }, [SECOND_GOAL_ID]: { ...filled(), included: false } };

    const bodies = toEntryBodies(forms, goals);

    expect(bodies).toHaveLength(1);
    expect(bodies[0]!.achievement_confirmed).toBe(false);
  });
});

describe("state tones", () => {
  it("colors a week by where it stands", () => {
    expect(EVIDENCE_STATE_TONE).toEqual({
      [IepEvidenceState.NOT_STARTED]: BadgeTone.NEUTRAL,
      [IepEvidenceState.DRAFT]: BadgeTone.WARNING,
      [IepEvidenceState.SUBMITTED]: BadgeTone.SUCCESS,
    });
  });
});

describe("evidenceSummary", () => {
  const goals = [evidenceGoal(), evidenceGoal({ id: "e7a10000-0000-4000-8000-0000000000aa" })];

  it("counts the goals that have an entry and the entries that confirm an achievement", () => {
    expect(evidenceSummary(goals, [])).toEqual({ written: 0, total: 2, achieved: 0 });
    expect(evidenceSummary(goals, [evidenceEntry({ goal_id: goals[0]!.id })])).toEqual({ written: 1, total: 2, achieved: 0 });
    expect(evidenceSummary(goals, [evidenceEntry({ goal_id: goals[0]!.id, achievement_confirmed: true }), evidenceEntry({ goal_id: goals[1]!.id })])).toEqual({ written: 2, total: 2, achieved: 1 });
  });

  it("does not count an entry of a goal that is no longer in effect as written, but counts its achievement", () => {
    expect(evidenceSummary(goals, [evidenceEntry({ goal_id: "e7a10000-0000-4000-8000-0000000000bb", achievement_confirmed: true })])).toEqual({ written: 0, total: 2, achieved: 1 });
  });
});
