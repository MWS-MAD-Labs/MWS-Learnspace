import { describe, expect, it } from "vitest";
import { NarrativeDoneProblem, NarrativeKind, NarrativePart, NarrativeProblem } from "#lib/constants/class-narrative.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { addGroup, availableFor, doneProblemsOf, draftOf, setEveryone, freeLevels, setObjectiveStudents, summaryDoneProblemsOf, summaryMoves, unleveled, withoutLevel, readKind, restCount, setStudents, groupOf, leftOut, narrativeMonthOptions, narrativeMonths, nextLevel, partsOf, problemsOf, removeGroup, requestOf, setLevel, setRest, setText, toggleStudent, type SubjectDraft } from "#lib/utils/class-narrative.ts";
import type { NarrativeSubject } from "#lib/validation/class-narrative.ts";

const ANA = { id: "a", full_name: "Ana Lestari" };
const BUDI = { id: "b", full_name: "Budi Santoso" };
const subject = (overrides: Partial<NarrativeSubject> = {}): NarrativeSubject => ({ subject_id: "s", subject_name: "Science", homeroom_held: false, by_religion: false, scale: null, focus: "Focus.", objectives: [], objective_levels: {}, version: 2, done: false, revision_parts: [], revision_levels: [], can_reopen: false, has_writer: true, writers: [], can_write: true, groups: [], ...overrides });
const empty: SubjectDraft = { focus: "", objectives: [], groups: [] };

describe("the draft of a narrative", () => {
  it("sends the objectives with their ids, trimmed and without the empty ones, and calls too long an objective over the limit", () => {
    const draft = { ...draftOf(subject({ objectives: [{ id: "o1", text: "  One " }, { id: "o2", text: " " }], objective_levels: { o1: { a: 3, b: 0 } } })) };
    expect(requestOf(draft, 2).objectives).toEqual([{ id: "o1", text: "One", levels: { a: 3, b: 0 } }]);
    expect(problemsOf({ ...draft, objectives: [{ id: "o1", text: "x".repeat(LIMITS.REPORT_OBJECTIVE_MAX + 1), levels: {} }] })).toContain(NarrativeProblem.TOO_LONG);
  });

  it("writes no words for a monthly subject: only its objectives and the level of each student at each", () => {
    expect(partsOf()).toEqual([]);
    expect(partsOf(NarrativeKind.MONTHLY)).toEqual([]);
  });

  it("puts each student at one level of an objective, moving them from the level they were at, and says who has none", () => {
    const draft: SubjectDraft = { focus: "F", objectives: [{ id: "o1", text: "One", levels: {} }, { id: "o2", text: "Two", levels: {} }], groups: [] };
    const students = [ANA, BUDI];
    expect(unleveled(draft, students)).toBe(4);
    let next = setObjectiveStudents(draft, "o1", 3, ["a"]);
    next = setObjectiveStudents(next, "o1", 0, ["b", "a"]);
    expect(next.objectives[0]!.levels).toEqual({ a: 0, b: 0 });
    expect(next.objectives[1]!.levels).toEqual({});
    expect(withoutLevel(next.objectives[1]!, students)).toEqual(students);
    expect(unleveled(next, students)).toBe(2);
    expect(setEveryone(next, "o1", 2, students).objectives[0]!.levels).toEqual({ a: 2, b: 2 });
    expect(requestOf(next, 1).groups).toEqual([]);
  });

  it("is ready to mark as done once an objective and every level are there, for a monthly subject, with no focus of its own", () => {
    const students = [ANA, BUDI];
    const base: SubjectDraft = { focus: "F", objectives: [{ id: "o1", text: "One", levels: { a: 3 } }], groups: [] };
    expect(doneProblemsOf({ ...base, focus: " " }, NarrativeKind.MONTHLY, students)).toEqual([NarrativeDoneProblem.LEVELS_MISSING]);
    expect(doneProblemsOf({ ...base, objectives: [] }, NarrativeKind.MONTHLY, students)).toEqual([NarrativeDoneProblem.NO_OBJECTIVES]);
    expect(doneProblemsOf(base, NarrativeKind.MONTHLY, students)).toEqual([NarrativeDoneProblem.LEVELS_MISSING]);
    expect(doneProblemsOf({ ...base, objectives: [{ id: "o1", text: "One", levels: { a: 3, b: 0 } }] }, NarrativeKind.MONTHLY, students)).toEqual([]);
  });

  it("asks the homeroom summary for every student in a level and every part of every level", () => {
    const students = [ANA, BUDI];
    const words = { [NarrativePart.HIGHLIGHTS]: "h", [NarrativePart.AREAS_OF_GROWTH]: "a", [NarrativePart.GOALS_NEXT_MONTH]: "g", [NarrativePart.CLASSROOM_SUPPORT]: "c", [NarrativePart.PARENTAL_SUPPORT]: "p", [NarrativePart.CLOSING]: "x", [NarrativePart.ACCOMPLISHMENTS]: "" };
    const focused = { ...empty, focus: "This month." };
    expect(summaryDoneProblemsOf(empty, students)).toEqual([NarrativeDoneProblem.NO_FOCUS, NarrativeDoneProblem.SUMMARY_LEVELS_MISSING, NarrativeDoneProblem.STUDENTS_LEFT_OUT]);
    expect(summaryDoneProblemsOf(focused, students)).toEqual([NarrativeDoneProblem.SUMMARY_LEVELS_MISSING, NarrativeDoneProblem.STUDENTS_LEFT_OUT]);
    const groups: SubjectDraft["groups"] = [1, 2, 3].map((level) => ({ level, is_rest: level === 2, student_ids: level === 2 ? [] : [level === 1 ? ANA.id : BUDI.id], texts: words }));
    expect(summaryDoneProblemsOf({ ...focused, groups: groups.map((group) => (group.level === 2 ? { ...group, texts: { ...words, [NarrativePart.HIGHLIGHTS]: "" } } : group)) }, students)).toEqual([NarrativeDoneProblem.TEXT_MISSING]);
    expect(summaryDoneProblemsOf({ ...focused, groups }, students)).toEqual([]);
    // A word between braces nothing fills holds it back, a teacher of a subject of the class does not.
    const spelt = groups.map((group) => (group.level === 1 ? { ...group, texts: { ...words, [NarrativePart.CLOSING]: "Dear {fater}, from {subject_teacher:science}." } } : group));
    expect(summaryDoneProblemsOf({ ...focused, groups: spelt }, students, undefined, ["Science"])).toEqual([NarrativeDoneProblem.UNKNOWN_TOKEN]);
    const known = groups.map((group) => (group.level === 1 ? { ...group, texts: { ...words, [NarrativePart.CLOSING]: "Dear {mother}, from {subject_teacher:science} for #N." } } : group));
    expect(summaryDoneProblemsOf({ ...focused, groups: known }, students, undefined, ["Science"])).toEqual([]);
    expect(summaryDoneProblemsOf({ ...focused, groups: known }, students, undefined, ["Math"])).toEqual([NarrativeDoneProblem.UNKNOWN_TOKEN]);
    expect(summaryDoneProblemsOf({ ...focused, groups: [{ ...groups[0]!, student_ids: [], texts: { ...words, [NarrativePart.HIGHLIGHTS]: "" } }, { ...groups[1]!, is_rest: true }, { ...groups[2]!, student_ids: [], texts: { ...words, [NarrativePart.HIGHLIGHTS]: "" } }] }, students)).toEqual([]);
  });

  it("gives every activity of a Mid Semester or Semester report the five texts, with no goals", () => {
    for (const kind of [NarrativeKind.MID_SEMESTER, NarrativeKind.SEMESTER]) {
      expect(partsOf(kind)).toEqual([NarrativePart.ACCOMPLISHMENTS, NarrativePart.AREAS_OF_GROWTH, NarrativePart.CLASSROOM_SUPPORT, NarrativePart.PARENTAL_SUPPORT, NarrativePart.CLOSING]);
    }
    expect(readKind("SEMESTER")).toBe(NarrativeKind.SEMESTER);
    expect(readKind("nonsense")).toBe(NarrativeKind.MONTHLY);
    expect(readKind(null)).toBe(NarrativeKind.MONTHLY);
  });

  it("takes the next free level, none when the three are used, and keeps the groups in the order of their levels", () => {
    let draft = addGroup(empty);
    expect(draft.groups.map((group) => group.level)).toEqual([1]);
    draft = addGroup(addGroup(draft));
    expect(draft.groups.map((group) => group.level)).toEqual([1, 2, 3]);
    expect(nextLevel(draft)).toBeNull();
    expect(addGroup(draft)).toBe(draft);
    expect(nextLevel(removeGroup(draft, 2))).toBe(2);
    expect(setLevel(removeGroup(draft, 3), 1, 3).groups.map((group) => group.level)).toEqual([2, 3]);
  });

  it("puts a student in one group only, and the rest takes whoever is not named", () => {
    let draft = addGroup(addGroup(empty));
    draft = toggleStudent(draft, 1, ANA.id, true);
    draft = toggleStudent(draft, 2, ANA.id, true);
    expect(draft.groups.map((group) => group.student_ids)).toEqual([[], [ANA.id]]);
    expect(groupOf(draft, ANA.id)?.level).toBe(2);
    expect(groupOf(draft, BUDI.id)).toBeNull();
    expect(leftOut(draft, [ANA, BUDI])).toEqual([BUDI]);
    draft = setRest(draft, 1, true);
    expect(groupOf(draft, BUDI.id)?.level).toBe(1);
    expect(leftOut(draft, [ANA, BUDI])).toEqual([]);
    expect(setRest(draft, 2, true).groups.map((group) => group.is_rest)).toEqual([false, true]);
  });

  it("tells what the server would refuse", () => {
    const named = toggleStudent(addGroup(empty), 1, ANA.id, true);
    expect(problemsOf(named)).toEqual([]);
    expect(problemsOf(addGroup(empty))).toEqual([NarrativeProblem.GROUP_WITHOUT_STUDENTS]);
    expect(problemsOf(setRest(addGroup(named), 2, true))).toEqual([]);
    const twoRests = { ...empty, groups: addGroup(addGroup(empty)).groups.map((group) => ({ ...group, is_rest: true })) };
    expect(problemsOf(twoRests)).toContain(NarrativeProblem.REST_REPEATED);
    const same = { ...named, groups: [...named.groups, { ...named.groups[0]!, level: 1 }] };
    expect(problemsOf(same)).toEqual(expect.arrayContaining([NarrativeProblem.LEVEL_REPEATED, NarrativeProblem.STUDENT_REPEATED]));
    expect(problemsOf(setText(named, 1, NarrativePart.CLOSING, "x".repeat(LIMITS.REPORT_CLOSING_MAX + 1)))).toEqual([NarrativeProblem.TOO_LONG]);
    expect(problemsOf({ ...named, focus: "x".repeat(LIMITS.REPORT_FOCUS_MAX + 1) })).toEqual([NarrativeProblem.TOO_LONG]);
  });

  it("is sent with the words trimmed, the empty parts left out, and no students for the rest", () => {
    const draft = setText(setText(setRest(toggleStudent(addGroup(empty), 1, ANA.id, true), 1, true), 1, NarrativePart.ACCOMPLISHMENTS, "  #N did well.  "), 1, NarrativePart.CLOSING, "   ");
    expect(requestOf({ ...draft, focus: " Focus. " }, 2)).toEqual({ expected_version: 2, focus: "Focus.", objectives: [], groups: [{ level: 1, is_rest: true, student_ids: [], texts: { accomplishments: "#N did well." } }] });
  });

  it("is made from what the server holds, with every part present", () => {
    const draft = draftOf(subject({ groups: [{ level: 3, is_rest: false, student_ids: [ANA.id], texts: { accomplishments: "Words." } }] }));
    expect(draft.groups[0]!.texts).toMatchObject({ accomplishments: "Words.", closing: "" });
    expect(draft.focus).toBe("Focus.");
  });

  it("lists the months around the one looked at", () => {
    expect(narrativeMonths("2026-12", 1, 2)).toEqual(["2026-11", "2026-12", "2027-01", "2027-02"]);
    expect(narrativeMonths("2026-12")).toHaveLength(12);
    // The months to pick are those of the school year up to this one, whichever month is chosen: an earlier one never hides the later ones.
    const year = ["2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12", "2027-01", "2027-02", "2027-03", "2027-04", "2027-05", "2027-06"];
    expect(narrativeMonthOptions("2026-07", year, "2026-12")).toEqual(["2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"]);
    expect(narrativeMonthOptions("2026-12", year, "2026-12")).toEqual(narrativeMonthOptions("2026-07", year, "2026-12"));
    // One from the address outside the school year stays; before the year is read, the twelve months up to this one.
    expect(narrativeMonthOptions("2025-01", year, "2026-12")[0]).toBe("2025-01");
    expect(narrativeMonthOptions("2026-12", [], "2026-12")).toEqual(narrativeMonths("2026-12", 11, 0));
  });

  it("adds the level asked for, offers only the free levels, and gives each student to one group", () => {
    let draft = addGroup(empty, 3);
    expect(draft.groups.map((group) => group.level)).toEqual([3]);
    expect(freeLevels(draft)).toEqual([1, 2]);
    expect(addGroup(draft, 3)).toBe(draft);
    draft = setStudents(addGroup(draft, 1), 3, [ANA.id, BUDI.id]);
    draft = setStudents(draft, 1, [ANA.id]);
    expect(draft.groups.map((group) => group.student_ids)).toEqual([[ANA.id], [BUDI.id]]);
    expect(availableFor(draft, 1, [ANA, BUDI])).toEqual([ANA]);
    expect(availableFor(draft, 3, [ANA, BUDI])).toEqual([BUDI]);
  });

  it("counts the students who fall into the group of the rest", () => {
    const draft = setStudents(addGroup(empty, 3), 3, [ANA.id]);
    expect(restCount(draft, [ANA, BUDI])).toBe(1);
    expect(restCount(setStudents(draft, 3, [ANA.id, BUDI.id]), [ANA, BUDI])).toBe(0);
  });

  it("groups moves between saved and draft levels, not initial assignments", () => {
    const group = (level: number, ids: string[]) => ({ level, is_rest: false, student_ids: ids, texts: {} as never });
    const before = { ...empty, groups: [group(1, [ANA.id]), group(2, [BUDI.id]), group(3, [])] };
    const after = { ...empty, groups: [group(1, []), group(2, [ANA.id]), group(3, [BUDI.id])] };
    expect(summaryMoves(before, after, [ANA, BUDI])).toEqual([
      { from: 1, to: 2, names: ["Ana Lestari"] },
      { from: 2, to: 3, names: ["Budi Santoso"] },
    ]);
    expect(summaryMoves(empty, after, [ANA, BUDI])).toEqual([]);
  });
});
