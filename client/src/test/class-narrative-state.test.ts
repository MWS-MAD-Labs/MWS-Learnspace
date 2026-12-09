import { afterEach, describe, expect, it, vi } from "vitest";
import { classNarrativesPath, classNarrativePath, classNarrativeReopenPath, midReportOverviewPath, classNarrativeReviewsPath, classNarrativeSubjectPath, classNarrativeDonePath, classReportOverviewPath, classNarrativeSummaryPath, classNarrativeSummaryDonePath } from "#lib/constants/api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { NarrativeKind, NarrativePart, SUMMARY_KEY } from "#lib/constants/class-narrative.ts";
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
  subjects: [{ subject_id: SCIENCE, subject_name: "Science", homeroom_held: false, focus: "", version: 0, done: false, has_writer: true, can_write: true, groups: [] }],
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
    const saved = narrative({ status: "DRAFT", version: 1, subjects: [{ subject_id: SCIENCE, subject_name: "Science", homeroom_held: false, focus: "Plants.", version: 1, done: false, has_writer: true, can_write: true, groups: [{ level: 3, is_rest: false, student_ids: [ANA], texts: { accomplishments: "#N did well." } }] }] });
    const fetchMock = mockApi({
      [classNarrativePath(CLASS, MONTH)]: [ok(narrative())],
      [classReportOverviewPath(CLASS, MONTH)]: [overview],
      [classNarrativeReviewsPath(CLASS, MONTH)]: [ok([])],
      [classNarrativesPath(CLASS)]: [ok([]), ok([]), ok([])],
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
    expect(JSON.parse(String(put[1]!.body))).toEqual({ expected_version: 0, focus: "Plants.", objectives: [], groups: [{ level: 3, is_rest: false, student_ids: [ANA], texts: { accomplishments: "#N did well." } }] });
    expect(state.canSave(SCIENCE)).toBe(false);
    expect(state.dirty).toBe(false);
    expect(state.narrative?.status).toBe("DRAFT");
  });

  it("marks a subject as done only when it is saved and nothing is waiting, and counts the subjects done", async () => {
    const complete = { focus: "Plants.", objectives: [{ id: "o1", text: "Name the parts" }], objective_levels: { o1: { [ANA]: 3, [BUDI]: 0 } }, groups: [] };
    const saved = (done: boolean) => ({ ...narrative().subjects[0]!, ...complete, version: 2, done });
    mockApi({
      [classNarrativePath(CLASS, MONTH)]: [ok(narrative({ status: "DRAFT", version: 1, subjects: [saved(false)] })), ok(narrative({ status: "EDITOR_REVIEW", version: 2, subjects: [saved(true)] }))],
      [classReportOverviewPath(CLASS, MONTH)]: [overview, overview],
      [classNarrativeReviewsPath(CLASS, MONTH)]: [ok([]), ok([])],
      [classNarrativesPath(CLASS)]: [ok([]), ok([]), ok([])],
      [classNarrativeDonePath(CLASS, MONTH, SCIENCE)]: [ok(true)],
    });
    const state = new ClassNarrativeState(CLASS, MONTH);
    await state.load();
    expect(state.progress).toEqual({ done: 0, total: 1 });
    state.setFocus(SCIENCE, "Changed.");
    expect(state.canMarkDone(SCIENCE)).toBe(false);
    state.setFocus(SCIENCE, "Plants.");
    expect(state.canMarkDone(SCIENCE)).toBe(true);
    await state.markDone(SCIENCE);
    expect(state.narrative?.status).toBe("EDITOR_REVIEW");
    expect(state.progress).toEqual({ done: 1, total: 1 });
  });

  it("takes the progress from the server, which counts the subjects the person does not see", async () => {
    mockApi({
      [classNarrativePath(CLASS, MONTH)]: [ok(narrative({ status: "DRAFT", version: 1, sees_all: false, progress: { done: 2, total: 6 } }))],
      [classReportOverviewPath(CLASS, MONTH)]: [overview],
      [classNarrativeReviewsPath(CLASS, MONTH)]: [ok([])],
      [classNarrativesPath(CLASS)]: [ok([])],
    });
    const state = new ClassNarrativeState(CLASS, MONTH);
    await state.load();
    expect(state.progress).toEqual({ done: 2, total: 6 });
    expect(state.narrative?.sees_all).toBe(false);
  });

  it("says what is missing before a subject can be marked as done, and does not allow it until it is complete", async () => {
    const saved = { ...narrative().subjects[0]!, version: 1, focus: "", objectives: [], groups: [{ level: 3, is_rest: false, student_ids: [ANA], texts: { accomplishments: "" } }] };
    mockApi({
      [classNarrativePath(CLASS, MONTH)]: [ok(narrative({ status: "DRAFT", version: 1, subjects: [saved] }))],
      [classReportOverviewPath(CLASS, MONTH)]: [overview],
      [classNarrativeReviewsPath(CLASS, MONTH)]: [ok([])],
      [classNarrativesPath(CLASS)]: [ok([])],
    });
    const state = new ClassNarrativeState(CLASS, MONTH);
    await state.load();
    expect(state.doneProblems(SCIENCE)).toEqual(["NO_FOCUS", "NO_OBJECTIVES"]);
    expect(state.canMarkDone(SCIENCE)).toBe(false);
    // With an objective, the students still need a level at it.
    state.setFocus(SCIENCE, "Plants.");
    state.addObjective(SCIENCE);
    state.setObjective(SCIENCE, state.draft(SCIENCE).objectives[0]!.id, "Name the parts");
    expect(state.doneProblems(SCIENCE)).toEqual(["LEVELS_MISSING"]);
    state.fillObjective(SCIENCE, state.draft(SCIENCE).objectives[0]!.id, 2);
    expect(state.doneProblems(SCIENCE)).toEqual([]);
  });

  it("locks a subject marked as done until it is reopened, and asks first when that pulls the narrative back from the editor", async () => {
    const done = (status: string, can_reopen: boolean) => narrative({ status, version: 3, subjects: [{ subject_id: SCIENCE, subject_name: "Science", homeroom_held: false, focus: "Plants.", version: 1, done: true, can_reopen, has_writer: true, can_write: true, groups: [] }] });
    const open = narrative({ status: "DRAFT", version: 4, subjects: [{ subject_id: SCIENCE, subject_name: "Science", homeroom_held: false, focus: "Plants.", version: 1, done: false, can_reopen: false, has_writer: true, can_write: true, groups: [] }] });
    const fetchMock = mockApi({
      [classNarrativePath(CLASS, MONTH)]: [ok(done("EDITOR_REVIEW", true)), ok(open)],
      [classReportOverviewPath(CLASS, MONTH)]: [overview, overview],
      [classNarrativeReviewsPath(CLASS, MONTH)]: [ok([]), ok([])],
      [classNarrativesPath(CLASS)]: [ok([]), ok([]), ok([])],
      [classNarrativeReopenPath(CLASS, MONTH, SCIENCE)]: [ok(true)],
    });
    const state = new ClassNarrativeState(CLASS, MONTH);
    await state.load();
    state.setFocus(SCIENCE, "Changed.");
    expect(state.draft(SCIENCE).focus).toBe("Plants.");
    expect(state.canSave(SCIENCE)).toBe(false);
    expect(state.canMarkDone(SCIENCE)).toBe(false);
    expect(state.canReopen(SCIENCE)).toBe(true);

    const pending = state.reopen(SCIENCE);
    expect(confirm.request?.title).toBe("Pull It Back from the Editor");
    confirm.answer(false);
    await pending;
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes("/reopen"))).toBe(false);

    const again = state.reopen(SCIENCE);
    confirm.answer(true);
    await again;
    expect(state.narrative?.status).toBe("DRAFT");
    state.setFocus(SCIENCE, "Changed.");
    expect(state.draft(SCIENCE).focus).toBe("Changed.");
  });

  it("asks for a reason to send it back, and only the editor may", async () => {
    mockApi({
      [classNarrativePath(CLASS, MONTH)]: [ok(narrative({ status: "EDITOR_REVIEW", version: 3 }))],
      [classReportOverviewPath(CLASS, MONTH)]: [overview],
      [classNarrativeReviewsPath(CLASS, MONTH)]: [ok([])],
      [classNarrativesPath(CLASS)]: [ok([]), ok([]), ok([])],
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
      [classNarrativesPath(CLASS)]: [ok([]), ok([]), ok([])],
    });
    const state = new ClassNarrativeState(CLASS, SEMESTER, NarrativeKind.SEMESTER);
    await state.load();
    expect(state.status).toBe(LoadStatus.OK);
    expect(state.students.map((row) => row.full_name)).toEqual(["Ana Lestari"]);
    expect((fetchMock.mock.calls as unknown as [string][]).map(([url]) => String(url))).toContain(`/api/classes/${CLASS}/semester-reports/${SEMESTER}/narrative`);
  });

  it("writes the homeroom summary like a card of its own: saved with its groups, done only when every student and every part is there, counted in the progress", async () => {
    const summary = (version: number, done: boolean, groups: object[]) => ({ version, focus_general: version > 0 ? "This month." : "", done, can_reopen: done, has_writer: true, writers: [], can_write: true, groups });
    const words = { highlights: "#N shone.", areas_of_growth: "a", goals_next_month: "g", classroom_support: "c", parental_support: "p", closing: "x" };
    const fetchMock = mockApi({
      [classNarrativePath(CLASS, MONTH)]: [ok(narrative({ status: "DRAFT", version: 1, summary: summary(0, false, []) })), ok(narrative({ status: "DRAFT", version: 1, summary: summary(1, false, []) }))],
      [classReportOverviewPath(CLASS, MONTH)]: [overview, overview],
      [classNarrativeReviewsPath(CLASS, MONTH)]: [ok([]), ok([])],
      [classNarrativesPath(CLASS)]: [ok([]), ok([])],
      [classNarrativeSummaryPath(CLASS, MONTH)]: [ok(narrative({ status: "DRAFT", version: 1, summary: summary(1, false, [{ level: 2, is_rest: true, student_ids: [], texts: words }]) }))],
      [classNarrativeSummaryDonePath(CLASS, MONTH)]: [ok(true)],
    });
    const state = new ClassNarrativeState(CLASS, MONTH);
    await state.load();
    expect(state.progress).toEqual({ done: 0, total: 2 });
    expect(state.doneProblems(SUMMARY_KEY)).toEqual(["NO_FOCUS", "STUDENTS_LEFT_OUT"]);
    state.setFocus(SUMMARY_KEY, "  This month.  ");
    state.addGroup(SUMMARY_KEY, 2);
    state.setRest(SUMMARY_KEY, 2, true);
    for (const [part, text] of Object.entries(words)) state.setText(SUMMARY_KEY, 2, part as NarrativePart, text);
    expect(state.canSave(SUMMARY_KEY)).toBe(true);
    await state.save(SUMMARY_KEY);
    const put = (fetchMock.mock.calls as unknown as [string, RequestInit | undefined][]).find(([url, init]) => init?.method === "PUT" && url.endsWith("/narrative/summary"))!;
    expect(JSON.parse(String(put[1]!.body))).toEqual({ expected_version: 0, focus_general: "This month.", groups: [{ level: 2, is_rest: true, student_ids: [], texts: words }] });
    expect(state.doneProblems(SUMMARY_KEY)).toEqual([]);
    expect(state.canMarkDone(SUMMARY_KEY)).toBe(true);
    await state.markDone(SUMMARY_KEY);
    expect((fetchMock.mock.calls as unknown as [string][]).some(([url]) => String(url).endsWith("/narrative/summary/done"))).toBe(true);
  });
});
