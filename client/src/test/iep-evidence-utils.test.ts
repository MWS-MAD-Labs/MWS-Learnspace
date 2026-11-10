import { describe, expect, it } from "vitest";
import { IepEvidenceState } from "#lib/constants/iep.ts";
import { BadgeTone } from "#lib/constants/ui.ts";
import {
  EVIDENCE_STATE_TONE,
  SCORES,
  canAchieve,
  emptyEntryForm,
  entryErrors,
  entryFormsOf,
  formsHaveErrors,
  includedGoalIds,
  mondayOf,
  toEntryBodies,
  weekLabel,
  weekName,
  weekOfMonth,
  weekOptions,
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

  it("names a week by its place in the month of its Monday, with the days beside it", () => {
    expect(weekLabel(THIS_WEEK)).toBe("Week 1, November 2026 (2 Nov to 8 Nov)");
    expect(weekLabel("2026-11-09")).toBe("Week 2, November 2026 (9 Nov to 15 Nov)");
    expect(weekLabel("2026-11-30")).toBe("Week 5, November 2026 (30 Nov to 6 Dec)");
    expect(weekLabel("2026-08-31")).toBe("Week 5, August 2026 (31 Aug to 6 Sept)");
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

  it("offers the current week first without an extra hint", () => {
    const options = weekOptions("2026-11-05", 3, []);
    expect(options.map((option) => option.value)).toEqual([THIS_WEEK, LAST_WEEK, "2026-10-19"]);
    expect(options[0]!.label).toBe("Week 1, Nov");
    expect(options.every((option) => !option.label.toLowerCase().includes("this week"))).toBe(true);
  });

  it("says in the label of a week that has no school", () => {
    const options = weekOptions("2026-11-05", 2, [], [LAST_WEEK]);
    expect(options.map((option) => option.label)).toEqual(["Week 1, Nov", "Week 4, Oct (No school)"]);
  });

  it("adds an older week that already holds evidence, once", () => {
    const options = weekOptions("2026-11-05", 2, ["2026-08-03", LAST_WEEK]);
    expect(options.map((option) => option.value)).toEqual([THIS_WEEK, LAST_WEEK, "2026-08-03"]);
  });
});

describe("the form of a goal", () => {
  it("starts blank, with the goal's own strategy to start from", () => {
    expect(emptyEntryForm(evidenceGoal())).toMatchObject({ included: false, score: "", achieved: false, strategy_support: "Picture cards at the door", response_outcome: "" });
  });

  it("fills only the goals the caller may write in this week, from the saved entry", () => {
    const week = evidenceWeek({
      goals: [evidenceGoal(), evidenceGoal({ id: SECOND_GOAL_ID, can_write: false }), evidenceGoal({ id: "9a1e0000-0000-4000-8000-000000000003", in_effect: false })],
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
