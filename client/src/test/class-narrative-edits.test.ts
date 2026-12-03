import { afterEach, describe, expect, it, vi } from "vitest";
import { classNarrativeCustomPath, classNarrativeEditsPath, classNarrativeEditsReviewPath, classNarrativeEditsRevisionPath, classNarrativeResetPath } from "#lib/constants/api.ts";
import { NarrativeKind, NarrativePart } from "#lib/constants/class-narrative.ts";
import { ClassNarrativeEditsState } from "#lib/stores/class-narrative-edits.svelte.ts";
import type { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { EditProblem, editPartsOf, editProblem } from "#lib/utils/class-narrative-edits.ts";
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

  it("saves the part with its reason, then reads what waits for the editor", async () => {
    const fetchMock = mockApi({
      [classNarrativeCustomPath(CLASS, "2026-11", ANA)]: [ok({})],
      [classNarrativeEditsPath(CLASS, "2026-11")]: [ok([{ id: EDIT, student: { id: ANA, full_name: "Ana Lestari" }, subject_name: null, field: "highlights", reason: "She did.", edited_by_name: "Teacher", created_at: "2026-11-02T00:00:00Z" }])],
    });
    const edits = new ClassNarrativeEditsState(CLASS, "2026-11", narrative(NarrativeKind.MONTHLY));
    Object.assign(edits, { studentId: ANA, subjectId: MATH, field: NarrativePart.HIGHLIGHTS, text: " Ana leads. ", reason: " She did. " });
    await edits.save();
    const [, init] = (fetchMock.mock.calls as unknown as [string, RequestInit][]).find(([url]) => url.endsWith("/custom"))!;
    expect(JSON.parse(String(init.body))).toEqual({ field: "highlights", text: "Ana leads.", reason: "She did." });
    expect(edits.pending).toHaveLength(1);
    expect(edits.text).toBe("");
  });

  it("goes back to the narrative after asking, and marks everything as reviewed", async () => {
    vi.spyOn(confirm, "ask").mockResolvedValue(true);
    const fetchMock = mockApi({
      [classNarrativeResetPath(CLASS, SEMESTER, ANA, NarrativeKind.SEMESTER)]: [ok({})],
      [classNarrativeEditsReviewPath(CLASS, SEMESTER, NarrativeKind.SEMESTER)]: [ok({})],
      [classNarrativeEditsPath(CLASS, SEMESTER, NarrativeKind.SEMESTER)]: [ok([])],
    });
    const edits = new ClassNarrativeEditsState(CLASS, SEMESTER, narrative(NarrativeKind.SEMESTER));
    const edit = { id: EDIT, student: { id: ANA, full_name: "Ana" }, subject_name: "Math", field: "closing", reason: "r", edited_by_name: "T", created_at: "" };
    await edits.reset(edit);
    const reset = (fetchMock.mock.calls as unknown as [string, RequestInit][]).find(([url]) => url.endsWith("/reset"))!;
    expect(JSON.parse(String(reset[1].body))).toEqual({ field: "closing", subject_id: MATH });
    edits.pending = [edit];
    await edits.reviewAll();
    expect((fetchMock.mock.calls as unknown as [string, RequestInit][]).some(([url]) => url.endsWith("/custom-edits/review"))).toBe(true);
    expect(edits.pending).toEqual([]);
  });

  it("sends a part back with a reason that must be written, and reads the list and the trail again", async () => {
    const edit = { id: EDIT, student: { id: ANA, full_name: "Ana" }, subject_name: "Math", field: "closing", reason: "r", edited_by_name: "T", created_at: "" };
    const load = vi.fn(async () => undefined);
    const fetchMock = mockApi({
      [classNarrativeEditsRevisionPath(CLASS, SEMESTER, NarrativeKind.SEMESTER)]: [ok({ revised: 1 })],
      [classNarrativeEditsPath(CLASS, SEMESTER, NarrativeKind.SEMESTER)]: [ok([])],
    });
    const edits = new ClassNarrativeEditsState(CLASS, SEMESTER, { ...narrative(NarrativeKind.SEMESTER), load } as unknown as ClassNarrativeState);
    edits.pending = [edit];
    edits.openRevise(edit);
    expect(edits.canRevise).toBe(false);
    await edits.submitRevise();
    expect(fetchMock).not.toHaveBeenCalled();
    edits.comment = " Keep the class words. ";
    await edits.submitRevise();
    const [, init] = (fetchMock.mock.calls as unknown as [string, RequestInit][]).find(([url]) => url.endsWith("/custom-edits/revision"))!;
    expect(JSON.parse(String(init.body))).toEqual({ ids: [EDIT], comment: "Keep the class words." });
    expect(edits.revising).toBeNull();
    expect(edits.pending).toEqual([]);
    expect(load).toHaveBeenCalledOnce();
  });
});
