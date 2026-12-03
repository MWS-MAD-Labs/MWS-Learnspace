import { afterEach, describe, expect, it, vi } from "vitest";
import { classNarrativePath, midReportOverviewPath, classNarrativeReviewsPath, classNarrativeSubjectPath, classNarrativeSubmitPath, classReportOverviewPath } from "#lib/constants/api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { NarrativeKind, NarrativePart } from "#lib/constants/class-narrative.ts";
import { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import { mockApi, ok } from "./academic-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto: vi.fn(), afterNavigate: () => undefined }));

const CLASS = "7c1e0000-0000-4000-8000-000000000001";
const ANA = "a0000000-0000-4000-8000-000000000001";
const BUDI = "a0000000-0000-4000-8000-000000000002";
const SCIENCE = "5a000000-0000-4000-8000-000000000001";
const MONTH = "2026-11";

const narrative = (overrides: object = {}) => ({
  status: null,
  version: 0,
  subjects: [{ subject_id: SCIENCE, subject_name: "Science", homeroom_held: false, focus: "", version: 0, can_write: true, groups: [] }],
  can_submit: false,
  can_decide: false,
  ...overrides,
});
const overview = ok({ month: MONTH, status: "DRAFT", subjects: [], students: [
  { id: ANA, full_name: "Ana Lestari", nick_name: "Ana", homeroom: "EMPTY", subjects: {} },
  { id: BUDI, full_name: "Budi Santoso", nick_name: "Budi", homeroom: "EMPTY", subjects: {} },
] });

afterEach(() => {
  toast.clear();
  vi.restoreAllMocks();
});

describe("the narrative of a class in a month", () => {
  it("loads the subjects and the students, saves only what is allowed, and keeps the draft it saved", async () => {
    const saved = narrative({ status: "DRAFT", version: 1, subjects: [{ subject_id: SCIENCE, subject_name: "Science", homeroom_held: false, focus: "Plants.", version: 1, can_write: true, groups: [{ level: 3, is_rest: false, student_ids: [ANA], texts: { accomplishments: "#N did well." } }] }] });
    const fetchMock = mockApi({
      [classNarrativePath(CLASS, MONTH)]: [ok(narrative())],
      [classReportOverviewPath(CLASS, MONTH)]: [overview],
      [classNarrativeReviewsPath(CLASS, MONTH)]: [ok([])],
      [classNarrativeSubjectPath(CLASS, MONTH, SCIENCE)]: [ok(saved)],
    });
    const state = new ClassNarrativeState(CLASS, MONTH);
    await state.load();
    expect(state.status).toBe(LoadStatus.OK);
    expect(state.students.map((row) => row.full_name)).toEqual(["Ana Lestari", "Budi Santoso"]);
    expect(state.canSave(SCIENCE)).toBe(false);

    state.addGroup(SCIENCE);
    expect(state.canSave(SCIENCE)).toBe(false);
    expect(state.problems(SCIENCE)).toHaveLength(1);
    state.toggleStudent(SCIENCE, 1, ANA, true);
    state.setLevel(SCIENCE, 1, 3);
    state.setText(SCIENCE, 3, NarrativePart.ACCOMPLISHMENTS, "#N did well.");
    state.setFocus(SCIENCE, "Plants.");
    expect(state.leftOut(SCIENCE).map((row) => row.id)).toEqual([BUDI]);
    expect(state.canSave(SCIENCE)).toBe(true);

    await state.save(SCIENCE);
    const put = (fetchMock.mock.calls as unknown as [unknown, RequestInit | undefined][]).find(([, init]) => init?.method === "PUT")!;
    expect(JSON.parse(String(put[1]!.body))).toEqual({ expected_version: 0, focus: "Plants.", groups: [{ level: 3, is_rest: false, student_ids: [ANA], texts: { accomplishments: "#N did well." } }] });
    expect(state.canSave(SCIENCE)).toBe(false);
    expect(state.dirty).toBe(false);
    expect(state.narrative?.status).toBe("DRAFT");
  });

  it("cannot be sent with something unsaved, and asks before sending", async () => {
    mockApi({
      [classNarrativePath(CLASS, MONTH)]: [ok(narrative({ status: "DRAFT", version: 2, can_submit: true })), ok(narrative({ status: "EDITOR_REVIEW", version: 3 }))],
      [classReportOverviewPath(CLASS, MONTH)]: [overview, overview],
      [classNarrativeReviewsPath(CLASS, MONTH)]: [ok([]), ok([])],
      [classNarrativeSubmitPath(CLASS, MONTH)]: [ok(true)],
    });
    const state = new ClassNarrativeState(CLASS, MONTH);
    await state.load();
    state.setFocus(SCIENCE, "Changed.");
    const ask = vi.spyOn(confirm, "ask").mockResolvedValue(true);
    await state.submit();
    expect(ask).not.toHaveBeenCalled();
    state.setFocus(SCIENCE, "");
    await state.submit();
    expect(ask).toHaveBeenCalledOnce();
    expect(state.narrative?.status).toBe("EDITOR_REVIEW");
  });

  it("asks for a reason to send it back, and only the editor may", async () => {
    mockApi({
      [classNarrativePath(CLASS, MONTH)]: [ok(narrative({ status: "EDITOR_REVIEW", version: 3 }))],
      [classReportOverviewPath(CLASS, MONTH)]: [overview],
      [classNarrativeReviewsPath(CLASS, MONTH)]: [ok([])],
    });
    const state = new ClassNarrativeState(CLASS, MONTH);
    await state.load();
    state.openRevision();
    expect(state.asking).toBe(false);
    expect(state.canRequestRevision).toBe(false);
  });

  it("is read for a semester by the activities and students of that report", async () => {
    const SEMESTER = "5e000000-0000-4000-8000-000000000001";
    const fetchMock = mockApi({
      [classNarrativePath(CLASS, SEMESTER, NarrativeKind.SEMESTER)]: [ok(narrative())],
      [midReportOverviewPath(CLASS, SEMESTER, "SEMESTER" as never)]: [ok({ activities: [], students: [{ id: ANA, full_name: "Ana Lestari", nick_name: "Ana", activities: {} }] })],
      [classNarrativeReviewsPath(CLASS, SEMESTER, NarrativeKind.SEMESTER)]: [ok([])],
    });
    const state = new ClassNarrativeState(CLASS, SEMESTER, NarrativeKind.SEMESTER);
    await state.load();
    expect(state.status).toBe(LoadStatus.OK);
    expect(state.students.map((row) => row.full_name)).toEqual(["Ana Lestari"]);
    expect((fetchMock.mock.calls as unknown as [string][]).map(([url]) => String(url))).toContain(`/api/classes/${CLASS}/semester-reports/${SEMESTER}/narrative`);
  });
});
