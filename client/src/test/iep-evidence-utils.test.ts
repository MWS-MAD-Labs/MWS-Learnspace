import { VersionChange, changedOnly, diffVersions } from "#lib/utils/iep-evidence-versions.ts";
import type { EvidenceVersionSnapshot } from "#lib/validation/iep-evidence.ts";
import { describe, expect, it } from "vitest";
import { IepEvidenceState } from "#lib/constants/iep.ts";
import { BadgeTone } from "#lib/constants/ui.ts";
import {
  EVIDENCE_STATE_TONE,
  EvidenceSection,
  SCORES,
  SCORING_GUIDE,
  WEEK_NOTES_LIMIT,
  canAchieve,
  evidenceSummary,
  emptyEntryForm,
  entryErrors,
  entryFormsOf,
  formsHaveErrors,
  includedGoalIds,
  mondayOf,
  emptyWeekNotes,
  scoreChoiceLabel,
  scoreName,
  sectionTitle,
  toWeekNotesBody,
  weekNotesComplete,
  weekNotesErrors,
  weekNotesOf,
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
      expect(weekLabel("2026-11-23")).toBe("Week 4, November 2026 | 23 – 30");
      expect(weekShortLabel("2026-12-01")).toBe("Week 1, Dec");
      expect(weekLabel("2026-11-27")).toBe("Week 4, November 2026 | 23 – 30");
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
    expect(weekLabel(THIS_WEEK)).toBe("Week 1, November 2026 | 2 – 8");
    expect(weekLabel("2026-11-09")).toBe("Week 2, November 2026 | 9 – 15");
    // Before the calendar is known a month has four weeks at most.
    expect(weekLabel("2026-11-30")).toBe("Week 4, November 2026 | 30 Nov – 6 Dec");
    expect(weekLabel("2026-08-31")).toBe("Week 4, August 2026 | 31 Aug – 6 Sept");
    expect(weekLabel("2026-09-07")).toBe("Week 1, September 2026 | 7 – 13");
    expect(weekName("2026-10-26")).toBe("Week 4, October 2026");
    expect(weekShortLabel("2026-10-26")).toBe("Week 4, Oct");
    expect(weekShortLabel("2026-09-07")).toBe("Week 1, Sept");
    expect(weekWithNote("2026-09-07", "Draft")).toBe("Week 1, Sept (Draft)");
    expect(weekWithNote("2026-09-07", "School holiday, Break", true)).toBe("Week 1, September 2026 | 7 – 13, School holiday, Break");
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
    const errors = entryErrors({ ...filled(), score: "", strategy_support: "  ", response_outcome: "" });
    expect(Object.keys(errors).sort()).toEqual(["response_outcome", "score", "strategy_support"]);
  });

  it("refuses a text beyond its limit and a score outside 1 to 5", () => {
    expect(entryErrors({ ...filled(), response_outcome: "x".repeat(4001) }).response_outcome).toBeDefined();
    expect(entryErrors({ ...filled(), strategy_support: "x".repeat(2001) }).strategy_support).toBeDefined();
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
  it("sends the included goals with the version they were read at, trimmed", () => {
    const goal = evidenceGoal({ lifecycle_version: 3 });
    const forms = { [GOAL_ID]: { ...filled(), response_outcome: "  Went well  " } };

    expect(toEntryBodies(forms, [goal])).toEqual([
      {
        goal_id: GOAL_ID,
        expected_goal_lifecycle_version: 3,
        score: 3,
        achievement_confirmed: false,
        strategy_support: "Picture cards at the door",
        response_outcome: "Went well",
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

describe("the notes of the whole week", () => {
  const written = { strengths: "Warm", challenges: "A reminder", special_note: "", home_school_points: ["Practise at home"] };

  it("asks for the strengths, the challenges and one point for the home, and not for the special note", () => {
    expect(weekNotesErrors(emptyWeekNotes())).toMatchObject({ strengths: expect.any(String), challenges: expect.any(String), home_school_points: expect.any(String) });
    expect(Object.keys(weekNotesErrors(written))).toEqual([]);
    expect(weekNotesComplete({ ...written, strengths: "  " })).toBe(false);
    expect(weekNotesComplete({ ...written, home_school_points: ["", "  "] })).toBe(false);
    expect(weekNotesComplete(written)).toBe(true);
  });

  it("sends the notes trimmed, with the empty points dropped and an empty special note as null", () => {
    expect(toWeekNotesBody({ strengths: " Warm ", challenges: " A reminder ", special_note: "  ", home_school_points: [" One ", "", "Two"] })).toEqual({ strengths: "Warm", challenges: "A reminder", special_note: null, home_school_points: ["One", "Two"] });
    expect(toWeekNotesBody({ ...written, special_note: " Math was heavy " }).special_note).toBe("Math was heavy");
  });

  it("opens a week with no points on one empty row, and a week with points on those points", () => {
    expect(weekNotesOf(evidenceWeek()).home_school_points).toEqual([""]);
    expect(weekNotesOf(evidenceWeek({ strengths: "Warm", special_note: "Note", home_school_points: ["A", "B"] }))).toEqual({ strengths: "Warm", challenges: "", special_note: "Note", home_school_points: ["A", "B"] });
  });

  it("keeps each text to the limit of the server", () => {
    expect(WEEK_NOTES_LIMIT).toEqual({ strengths: 2000, challenges: 2000, special_note: 2000 });
  });
});

describe("the sections of a week", () => {
  it("are lettered in the order they are shown, from A to E, with no letter skipped", () => {
    expect(Object.values(EvidenceSection).map(sectionTitle)).toEqual(["A. Progress Monitoring", "B. Strengths Observed This Week", "C. Challenges / Areas Needing Support", "D. Home-School Connection", "E. Documentation"]);
  });
});

describe("the scores", () => {
  it("have a name from 1 to 5 and a guide that says what each means", () => {
    expect(SCORES.map(scoreName)).toEqual(["Not Yet Observed", "Emerging", "Developing", "Consistent", "Independent"]);
    expect(scoreChoiceLabel("3")).toBe("3 (Developing)");
    expect(SCORING_GUIDE.map((level) => `${level.score} = ${level.name}`)).toEqual(["1 = Not Yet Observed", "2 = Emerging", "3 = Developing", "4 = Consistent", "5 = Independent"]);
    expect(SCORING_GUIDE.every((level) => level.meaning.length > 40)).toBe(true);
  });
});

describe("what changed between two versions of a week", () => {
  const snap = (over: Partial<EvidenceVersionSnapshot> = {}): EvidenceVersionSnapshot => ({
    strengths: "Warm",
    challenges: "A reminder",
    special_note: null,
    home_school_points: ["Practise names"],
    entries: [{ goal_id: "9a1e0000-0000-4000-8000-000000000001", goal_text: "Greets a classmate", score: 3, achievement_confirmed: false, strategy_support: "Cards", response_outcome: "Two classmates" }],
    ...over,
  });

  it("marks each note and each field of each goal as the same, changed, added or removed", () => {
    const older = snap();
    const newer = snap({
      strengths: "Warm and kind",
      special_note: "Heavy week",
      home_school_points: ["Practise names", "Read together"],
      entries: [
        { goal_id: "9a1e0000-0000-4000-8000-000000000001", goal_text: "Greets a classmate", score: 4, achievement_confirmed: false, strategy_support: "Cards", response_outcome: "Three classmates" },
        { goal_id: "9a1e0000-0000-4000-8000-000000000002", goal_text: "Asks for a break", score: 2, achievement_confirmed: false, strategy_support: "Card", response_outcome: "Once" },
      ],
    });

    const result = diffVersions(older, newer);

    const change = (id: string) => result.find((item) => item.id === id)!.change;
    expect(change("strengths")).toBe(VersionChange.CHANGED);
    expect(change("challenges")).toBe(VersionChange.SAME);
    expect(change("special_note")).toBe(VersionChange.CHANGED);
    expect(change("home")).toBe(VersionChange.CHANGED);
    expect(change("9a1e0000-0000-4000-8000-000000000001:score")).toBe(VersionChange.CHANGED);
    expect(change("9a1e0000-0000-4000-8000-000000000001:strategy")).toBe(VersionChange.SAME);
    expect(change("9a1e0000-0000-4000-8000-000000000002:score")).toBe(VersionChange.ADDED);
    expect(diffVersions(newer, older).find((item) => item.id === "9a1e0000-0000-4000-8000-000000000002:outcome")!.change).toBe(VersionChange.REMOVED);
    expect(changedOnly(result).map((item) => item.id)).not.toContain("challenges");
    expect(result.find((item) => item.id === "9a1e0000-0000-4000-8000-000000000002:score")).toMatchObject({ group: "Asks for a break", before: "", after: "2" });
  });

  it("finds nothing changed between a version and itself", () => {
    expect(changedOnly(diffVersions(snap(), snap()))).toEqual([]);
  });
});
