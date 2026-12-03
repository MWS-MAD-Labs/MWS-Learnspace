import { afterEach, describe, expect, it, vi } from "vitest";
import { classNarrativeCustomPath, classNarrativeEditsPath, classNarrativeResetPath } from "#lib/constants/api.ts";
import { NarrativeKind, NarrativePart, NarrativeStatus } from "#lib/constants/class-narrative.ts";
import { ClassNarrativeEditsState } from "#lib/stores/class-narrative-edits.svelte.ts";
import type { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { EditProblem, editPartsOf, editProblem, editsByStudent, existingEdit, isEditableNarrative, partCountLabel } from "#lib/utils/class-narrative-edits.ts";
import { mockApi, ok } from "./academic-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto: vi.fn(), afterNavigate: () => undefined }));

const CLASS = "7c1e0000-0000-4000-8000-000000000001";
const ANA = "a0000000-0000-4000-8000-000000000001";
const MATH = "5a000000-0000-4000-8000-000000000001";
const EDIT = "e0000000-0000-4000-8000-000000000001";
const SEMESTER = "5e000000-0000-4000-8000-000000000001";

const narrative = (kind: NarrativeKind) =>
  ({ kind, narrative: { subjects: [{ subject_id: MATH, subject_name: "Math", homeroom_held: true, can_write: true }] } }) as unknown as ClassNarrativeState;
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
    expect(edits.text).toBe("");
    // The form closes once the part is saved.
    expect(edits.open).toBe(false);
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

  it("opens the form empty and closes it without saving", () => {
    const edits = new ClassNarrativeEditsState(CLASS, "2026-11", narrative(NarrativeKind.MONTHLY));
    Object.assign(edits, { studentId: ANA, field: NarrativePart.CLOSING, text: "old", reason: "old" });
    edits.openForm();
    expect(edits.open).toBe(true);
    expect([edits.studentId, edits.field, edits.text, edits.reason]).toEqual(["", "", "", ""]);
    edits.closeForm();
    expect(edits.open).toBe(false);
  });

  it("groups the parts by student, by name, each student's parts in the order written", () => {
    const part = (id: string, student: string, name: string, created_at: string) => ({ id, student: { id: student, full_name: name }, subject_name: null, field: "closing", reason: "r", text: "t", edited_by_name: "T", created_at });
    const groups = editsByStudent([part("1", "b", "Budi", "2026-11-02"), part("2", "a", "Ana", "2026-11-03"), part("3", "a", "Ana", "2026-11-01")]);
    expect(groups.map((group) => [group.student.full_name, group.parts.map((row) => row.id)])).toEqual([["Ana", ["3", "2"]], ["Budi", ["1"]]]);
    expect([partCountLabel(1), partCountLabel(2)]).toEqual(["1 part", "2 parts"]);
    expect(editsByStudent([])).toEqual([]);
  });

  it("resets every part of one student after one question, and none of another", async () => {
    const ask = vi.spyOn(confirm, "ask").mockResolvedValue(true);
    const fetchMock = mockApi({
      [classNarrativeResetPath(CLASS, SEMESTER, ANA, NarrativeKind.SEMESTER)]: [ok({})],
      [classNarrativeEditsPath(CLASS, SEMESTER, NarrativeKind.SEMESTER)]: [ok([])],
    });
    const edits = new ClassNarrativeEditsState(CLASS, SEMESTER, narrative(NarrativeKind.SEMESTER));
    const part = (field: string) => ({ id: field, student: { id: ANA, full_name: "Ana" }, subject_name: "Math", field, reason: "r", text: "t", edited_by_name: "T", created_at: "" });
    await edits.resetStudent({ student: { id: ANA, full_name: "Ana" }, parts: [part("closing"), part("accomplishments")] });
    expect(ask).toHaveBeenCalledOnce();
    const resets = (fetchMock.mock.calls as unknown as [string, RequestInit][]).filter(([url]) => url.endsWith("/reset"));
    expect(resets.map(([, init]) => JSON.parse(String(init.body)).field)).toEqual(["closing", "accomplishments"]);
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

  it("opens a part to change with the student and part fixed, and saves the new words over it", async () => {
    const fetchMock = mockApi({
      [classNarrativeCustomPath(CLASS, "2026-11", ANA)]: [ok({})],
      [classNarrativeEditsPath(CLASS, "2026-11")]: [ok([])],
    });
    const edits = new ClassNarrativeEditsState(CLASS, "2026-11", narrative(NarrativeKind.MONTHLY));
    const row = { id: EDIT, student: { id: ANA, full_name: "Ana" }, subject_name: null, field: "closing", reason: "Why.", text: "Old.", edited_by_name: "T", created_at: "" };
    edits.rows = [row];
    edits.editPart(row);
    expect(edits.editing).toEqual(row);
    expect([edits.studentId, edits.field, edits.text, edits.reason, edits.open]).toEqual([ANA, "closing", "Old.", "Why.", true]);
    edits.text = " Better. ";
    await edits.save();
    const [, init] = (fetchMock.mock.calls as unknown as [string, RequestInit][]).find(([url]) => url.endsWith("/custom"))!;
    expect(JSON.parse(String(init.body))).toEqual({ field: "closing", text: "Better.", reason: "Why." });
    expect(edits.open).toBe(false);
  });
});
