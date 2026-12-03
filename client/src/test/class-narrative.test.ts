import { describe, expect, it } from "vitest";
import { NarrativeKind, NarrativePart, NarrativeProblem } from "#lib/constants/class-narrative.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { addGroup, availableFor, draftOf, freeLevels, readKind, restCount, setStudents, groupOf, leftOut, narrativeMonths, nextLevel, partsOf, problemsOf, removeGroup, requestOf, setLevel, setRest, setText, toggleStudent, type SubjectDraft } from "#lib/utils/class-narrative.ts";
import type { NarrativeSubject } from "#lib/validation/class-narrative.ts";

const ANA = { id: "a", full_name: "Ana Lestari" };
const BUDI = { id: "b", full_name: "Budi Santoso" };
const subject = (overrides: Partial<NarrativeSubject> = {}): NarrativeSubject => ({ subject_id: "s", subject_name: "Science", homeroom_held: false, focus: "Focus.", objectives: [], version: 2, done: false, can_reopen: false, has_writer: true, writers: [], can_write: true, groups: [], ...overrides });
const empty: SubjectDraft = { focus: "", objectives: [], groups: [] };

describe("the draft of a narrative", () => {
  it("sends the objectives with their ids, trimmed and without the empty ones, and calls too long an objective over the limit", () => {
    const draft = { ...draftOf(subject({ objectives: [{ id: "o1", text: "  One " }, { id: "o2", text: " " }] })) };
    expect(requestOf(draft, 2).objectives).toEqual([{ id: "o1", text: "One" }]);
    expect(problemsOf({ ...draft, objectives: [{ id: "o1", text: "x".repeat(LIMITS.REPORT_OBJECTIVE_MAX + 1) }] })).toContain(NarrativeProblem.TOO_LONG);
  });

  it("holds all the parts for a homeroom subject and only the accomplishments for another", () => {
    expect(partsOf({ homeroom_held: true })).toHaveLength(6);
    expect(partsOf({ homeroom_held: false })).toEqual([NarrativePart.ACCOMPLISHMENTS]);
  });

  it("gives every activity of a Mid Semester or Semester report the five texts, with no goals", () => {
    for (const kind of [NarrativeKind.MID_SEMESTER, NarrativeKind.SEMESTER]) {
      expect(partsOf({ homeroom_held: false }, kind)).toEqual([NarrativePart.ACCOMPLISHMENTS, NarrativePart.AREAS_OF_GROWTH, NarrativePart.CLASSROOM_SUPPORT, NarrativePart.PARENTAL_SUPPORT, NarrativePart.CLOSING]);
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
});
