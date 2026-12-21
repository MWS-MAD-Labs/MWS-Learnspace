import { afterEach, describe, expect, it, vi } from "vitest";
import { classNarrativeCustomPath, classNarrativeEditsPath, classNarrativeResetPath } from "#lib/constants/api.ts";
import { NarrativeKind, NarrativePart, NarrativeStatus } from "#lib/constants/class-narrative.ts";
import { ClassNarrativeEditsState } from "#lib/stores/class-narrative-edits.svelte.ts";
import type { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { EditProblem, editPartsOf, editProblem, classTextOf, editCounts, existingEdit, isEditableNarrative, partCountLabel } from "#lib/utils/class-narrative-edits.ts";
import { mockApi, ok } from "./academic-fixtures.ts";

vi.mock("$app/navigation", () => ({ goto: vi.fn(), afterNavigate: () => undefined }));

const CLASS = "7c1e0000-0000-4000-8000-000000000001";
const ANA = "a0000000-0000-4000-8000-000000000001";
const MATH = "5a000000-0000-4000-8000-000000000001";
const EDIT = "e0000000-0000-4000-8000-000000000001";
const SEMESTER = "5e000000-0000-4000-8000-000000000001";

const narrative = (kind: NarrativeKind) =>
  ({ kind, students: [{ id: ANA, full_name: "Ana" }], narrative: { subjects: [{ subject_id: MATH, subject_name: "Math", homeroom_held: true, can_write: true }] } }) as unknown as ClassNarrativeState;
const form = { studentId: ANA, subjectId: "", field: NarrativePart.HIGHLIGHTS, text: "Ana leads.", reason: "She did.", kind: NarrativeKind.MONTHLY };

afterEach(() => vi.restoreAllMocks());

describe("the parts changed for one student", () => {
  it("names a subject for every text of a semester, and for no part of a monthly report", () => {
    expect(editPartsOf(NarrativeKind.MONTHLY, { subject_id: "m" })).toEqual([NarrativePart.HIGHLIGHTS, NarrativePart.AREAS_OF_GROWTH, NarrativePart.GOALS_NEXT_MONTH, NarrativePart.CLASSROOM_SUPPORT, NarrativePart.PARENTAL_SUPPORT, NarrativePart.CLOSING]);
    expect(editPartsOf(NarrativeKind.SEMESTER, { subject_id: "s" })).not.toContain(NarrativePart.GOALS_NEXT_MONTH);
    expect(editPartsOf(NarrativeKind.SEMESTER, undefined)).toEqual([]);
    expect(editProblem({ ...form, field: NarrativePart.CLOSING })).toBeNull();
    expect(editProblem({ ...form, kind: NarrativeKind.SEMESTER, field: NarrativePart.ACCOMPLISHMENTS })).toBe(EditProblem.SUBJECT);
    expect(editProblem({ ...form, kind: NarrativeKind.SEMESTER, field: NarrativePart.CLOSING, subjectId: "" })).toBe(EditProblem.SUBJECT);
  });

  it("needs the student, the part, a text, and a reason", () => {
    expect(editProblem(form)).toBeNull();
    expect(editProblem({ ...form, studentId: "" })).toBe(EditProblem.STUDENT);
    expect(editProblem({ ...form, field: "" })).toBe(EditProblem.PART);
    expect(editProblem({ ...form, text: "  " })).toBe(EditProblem.TEXT);
    expect(editProblem({ ...form, reason: " " })).toBe(EditProblem.REASON);
    expect(editProblem({ ...form, field: NarrativePart.CLOSING, subjectId: "", text: "x".repeat(201) })).toBe(EditProblem.TOO_LONG);
  });

  it("saves the part with its reason, then reads the list", async () => {
    const fetchMock = mockApi({
      [classNarrativeCustomPath(CLASS, "2026-11", ANA)]: [ok({})],
      [classNarrativeEditsPath(CLASS, "2026-11")]: [ok([{ id: EDIT, student: { id: ANA, full_name: "Ana Lestari" }, subject_name: null, field: "highlights", reason: "She did.", edited_by_name: "Teacher", created_at: "2026-11-02T00:00:00Z" }])],
    });
    const edits = new ClassNarrativeEditsState(CLASS, "2026-11", narrative(NarrativeKind.MONTHLY));
    Object.assign(edits, { studentId: ANA, subjectId: MATH, field: NarrativePart.HIGHLIGHTS, text: " Ana leads. ", reason: " She did. " });
    await edits.save();
    const [, init] = (fetchMock.mock.calls as unknown as [string, RequestInit][]).find(([url]) => url.endsWith("/custom"))!;
    expect(JSON.parse(String(init.body))).toEqual({ field: "highlights", text: "Ana leads.", reason: "She did." });
    expect(edits.rows).toHaveLength(1);
    // The saved part stays in the form, read back from the list.
    expect([edits.open, edits.studentId, edits.field]).toEqual([true, ANA, "highlights"]);
  });

  it("goes back to the narrative after asking, and reads the list again", async () => {
    vi.spyOn(confirm, "ask").mockResolvedValue(true);
    const fetchMock = mockApi({
      [classNarrativeResetPath(CLASS, SEMESTER, ANA, NarrativeKind.SEMESTER)]: [ok({})],
      [classNarrativeEditsPath(CLASS, SEMESTER, NarrativeKind.SEMESTER)]: [ok([])],
    });
    const edits = new ClassNarrativeEditsState(CLASS, SEMESTER, narrative(NarrativeKind.SEMESTER));
    const edit = { id: EDIT, student: { id: ANA, full_name: "Ana" }, subject_name: "Math", field: "closing", reason: "r", text: "t", edited_by_name: "T", created_at: "" };
    edits.rows = [edit];
    await edits.reset(edit);
    const reset = (fetchMock.mock.calls as unknown as [string, RequestInit][]).find(([url]) => url.endsWith("/reset"))!;
    expect(JSON.parse(String(reset[1].body))).toEqual({ field: "closing", subject_id: MATH });
    expect(edits.rows).toEqual([]);
  });

  it("lets a part be written only while the narrative is a draft or was sent back", () => {
    expect([undefined, null, NarrativeStatus.DRAFT, NarrativeStatus.REVISION_REQUESTED].every((status) => isEditableNarrative(status))).toBe(true);
    expect([NarrativeStatus.EDITOR_REVIEW, NarrativeStatus.APPROVED].some((status) => isEditableNarrative(status))).toBe(false);
  });

  it("opens the form with Add on the first student and part with no words yet, and Cancel puts back the words written for the part", () => {
    const edits = new ClassNarrativeEditsState(CLASS, "2026-11", narrative(NarrativeKind.MONTHLY));
    Object.assign(edits, { studentId: ANA, field: NarrativePart.CLOSING, text: "old", reason: "old" });
    edits.openForm();
    expect(edits.open).toBe(true);
    expect([edits.studentId, edits.field, edits.text, edits.reason, edits.changed]).toEqual([ANA, NarrativePart.HIGHLIGHTS, "", "", false]);
    const row = { id: EDIT, student: { id: ANA, full_name: "Ana" }, subject_name: null, field: "closing", reason: "Why.", text: "Old.", edited_by_name: "T", created_at: "" };
    edits.rows = [row];
    edits.show(row);
    edits.text = "Changed.";
    expect(edits.changed).toBe(true);
    edits.revert();
    expect([edits.text, edits.changed]).toEqual(["Old.", false]);
  });

  it("keeps words typed for a new part when the student changes, and empties the form when leaving a written part", () => {
    const edits = new ClassNarrativeEditsState(CLASS, "2026-11", narrative(NarrativeKind.MONTHLY));
    const row = { id: EDIT, student: { id: ANA, full_name: "Ana" }, subject_name: null, field: "closing", reason: "Why.", text: "Old.", edited_by_name: "T", created_at: "" };
    edits.rows = [row];
    edits.openForm();
    edits.text = "Draft.";
    edits.chooseStudent("b0000000-0000-4000-8000-000000000002");
    expect(edits.text).toBe("Draft.");
    edits.show(row);
    edits.choosePart(NarrativePart.HIGHLIGHTS);
    expect([edits.text, edits.reason]).toEqual(["", ""]);
  });

  it("counts the parts of each student, and finds the text the class gets for the level of a student", () => {
    const part = (id: string, student: string) => ({ id, student: { id: student, full_name: student }, subject_name: null, field: "closing", reason: "r", text: "t", edited_by_name: "T", created_at: "" });
    expect([...editCounts([part("1", "a"), part("2", "a"), part("3", "b")])]).toEqual([["a", 2], ["b", 1]]);
    expect([partCountLabel(1), partCountLabel(2)]).toEqual(["1 part", "2 parts"]);
    const texts = (closing: string) => ({ closing }) as never;
    const draft = { focus: "", objectives: [], groups: [{ level: 3, is_rest: false, student_ids: [ANA], texts: texts("Top.") }, { level: 2, is_rest: true, student_ids: [], texts: texts("Rest.") }] };
    expect(classTextOf(draft, ANA, "closing")).toBe("Top.");
    expect(classTextOf(draft, "other", "closing")).toBe("Rest.");
    expect(classTextOf({ ...draft, groups: [] }, ANA, "closing")).toBe("");
  });

  it("finds the part already written for a student, and brings its words into the form to change", () => {
    const edits = new ClassNarrativeEditsState(CLASS, "2026-11", narrative(NarrativeKind.MONTHLY));
    const row = { id: EDIT, student: { id: ANA, full_name: "Ana" }, subject_name: null, field: "closing", reason: "r", text: "Old closing.", edited_by_name: "T", created_at: "" };
    edits.rows = [row];
    expect(existingEdit(edits.rows, [], { studentId: ANA, subjectId: "", field: "closing" })).toEqual(row);
    expect(existingEdit(edits.rows, [], { studentId: ANA, subjectId: "", field: "highlights" })).toBeNull();
    expect(existingEdit(edits.rows, [], { studentId: "", subjectId: "", field: "closing" })).toBeNull();
    edits.openForm();
    edits.chooseStudent(ANA);
    edits.choosePart(NarrativePart.CLOSING);
    expect([edits.text, edits.reason]).toEqual(["Old closing.", "r"]);
    // Nothing differs yet, so Save has nothing to do; a change turns it on.
    expect(edits.canSave).toBe(false);
    edits.text = "New closing.";
    expect(edits.canSave).toBe(true);
  });

  it("opens a part to change, and saves the new words over it", async () => {
    const fetchMock = mockApi({
      [classNarrativeCustomPath(CLASS, "2026-11", ANA)]: [ok({})],
      [classNarrativeEditsPath(CLASS, "2026-11")]: [ok([])],
    });
    const edits = new ClassNarrativeEditsState(CLASS, "2026-11", narrative(NarrativeKind.MONTHLY));
    const row = { id: EDIT, student: { id: ANA, full_name: "Ana" }, subject_name: null, field: "closing", reason: "Why.", text: "Old.", edited_by_name: "T", created_at: "" };
    edits.rows = [row];
    edits.show(row);
    expect([edits.studentId, edits.field, edits.text, edits.reason, edits.open]).toEqual([ANA, "closing", "Old.", "Why.", true]);
    edits.text = " Better. ";
    await edits.save();
    const [, init] = (fetchMock.mock.calls as unknown as [string, RequestInit][]).find(([url]) => url.endsWith("/custom"))!;
    expect(JSON.parse(String(init.body))).toEqual({ field: "closing", text: "Better.", reason: "Why." });
    expect(edits.open).toBe(true);
  });
});
