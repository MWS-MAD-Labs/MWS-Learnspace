import { afterEach, describe, expect, it, vi } from "vitest";
import { classNarrativeDecisionPath, classNarrativesPath, classNarrativePath, classNarrativeReopenPath, midReportOverviewPath, classNarrativeReviewsPath, classNarrativeSubjectPath, classNarrativeDonePath, classReportOverviewPath, classNarrativeSummaryPath, classNarrativeSummaryDonePath } from "#lib/constants/api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { HomeroomSummarySection, NarrativeKind, NarrativePart, SUMMARY_KEY } from "#lib/constants/class-narrative.ts";
import { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import { sendRevisionMessage } from "#lib/utils/class-narrative.ts";
import { mockApi, ok } from "./academic-fixtures.ts";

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
  it("saves and completes Learning Focus while keeping unsaved Levels", async () => {
    const summary = { version: 0, focus_general: "", done: false, focus_done: false, levels_done: false, has_writer: true, can_write: true, groups: [] };
    const saved = { ...summary, version: 1, focus_general: "This month." };
    const fetchMock = mockApi({
      [classNarrativePath(CLASS, MONTH)]: [ok(narrative({ summary })), ok(narrative({ summary: { ...saved, focus_done: true } }))],
      [classReportOverviewPath(CLASS, MONTH)]: [overview],
      [classNarrativeReviewsPath(CLASS, MONTH)]: [ok([])],
      [classNarrativesPath(CLASS)]: [ok([])],
      [classNarrativeSummaryPath(CLASS, MONTH)]: [ok(narrative({ summary: saved }))],
      [`${classNarrativeSummaryDonePath(CLASS, MONTH)}?section=focus`]: [ok(true)],
    });
    const state = new ClassNarrativeState(CLASS, MONTH);
    await state.load();
    state.setFocus(SUMMARY_KEY, "This month.");
    state.setStudents(SUMMARY_KEY, 2, [ANA]);
    await state.save(SUMMARY_KEY, undefined, HomeroomSummarySection.FOCUS);
    const put = (fetchMock.mock.calls as unknown as [string, RequestInit][]).find(([, init]) => init.method === "PUT")!;
    expect(JSON.parse(String(put[1].body))).toEqual({ expected_version: 0, focus_general: "This month." });
    expect(state.canMarkDone(SUMMARY_KEY, HomeroomSummarySection.FOCUS)).toBe(true);
    await state.markDone(SUMMARY_KEY, HomeroomSummarySection.FOCUS);
    expect(state.summaryUnit(HomeroomSummarySection.FOCUS)?.done).toBe(true);
    expect(state.summaryUnit(HomeroomSummarySection.LEVELS)?.done).toBe(false);
    expect(state.draft(SUMMARY_KEY).groups.find((group) => group.level === 2)?.student_ids).toEqual([ANA]);
    expect(state.changed(SUMMARY_KEY, HomeroomSummarySection.LEVELS)).toBe(true);
  });

  const summaryState = () => {
    const state = new ClassNarrativeState(CLASS, MONTH);
    state.narrative = narrative({ summary: { version: 1, focus_general: "", done: false, can_reopen: false, has_writer: true, writers: [], can_write: true, groups: [] } }) as never;
    state.students = [{ id: ANA, full_name: "Ana Lestari" }, { id: BUDI, full_name: "Budi Santoso" }];
    state.drafts = { [SUMMARY_KEY]: { focus: "", objectives: [], groups: [1, 2, 3].map((level) => ({ level, is_rest: false, student_ids: [], texts: {} as never })) } };
    return state;
  };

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
    expect(state.progress).toEqual({ done: 0, total: 1, pending: [] });
    state.setFocus(SCIENCE, "Changed.");
    expect(state.canMarkDone(SCIENCE)).toBe(false);
    state.setFocus(SCIENCE, "Plants.");
    expect(state.canMarkDone(SCIENCE)).toBe(true);
    await state.markDone(SCIENCE);
    expect(state.narrative?.status).toBe("EDITOR_REVIEW");
    expect(state.progress).toEqual({ done: 1, total: 1, pending: [] });
  });

  it("asks the last required writer before Done sends the narrative to review", async () => {
    const complete = { focus: "Plants.", objectives: [{ id: "o1", text: "Name the parts" }], objective_levels: { o1: { [ANA]: 3, [BUDI]: 2 } }, groups: [] };
    const subject = { ...narrative().subjects[0]!, ...complete, version: 2, done: false };
    const fetchMock = mockApi({
      [classNarrativePath(CLASS, MONTH)]: [ok(narrative({ status: "DRAFT", version: 1, progress: { done: 1, total: 2, pending: [{ key: SCIENCE, name: "Science", writers: ["Guru Science"] }] }, subjects: [subject] })), ok(narrative({ status: "EDITOR_REVIEW", version: 2, progress: { done: 2, total: 2, pending: [] }, subjects: [{ ...subject, done: true }] }))],
      [classReportOverviewPath(CLASS, MONTH)]: [overview, overview],
      [classNarrativeReviewsPath(CLASS, MONTH)]: [ok([]), ok([])],
      [classNarrativesPath(CLASS)]: [ok([]), ok([])],
      [classNarrativeDonePath(CLASS, MONTH, SCIENCE)]: [ok(true)],
    });
    const state = new ClassNarrativeState(CLASS, MONTH);
    await state.load();

    const cancelled = state.markDone(SCIENCE);
    expect(confirm.request?.title).toBe("Complete and Send to Review?");
    expect(confirm.request?.confirmLabel).toBe("Complete and Send");
    confirm.answer(false);
    await cancelled;
    expect((fetchMock.mock.calls as unknown as [string][]).some(([url]) => url.endsWith("/done"))).toBe(false);

    const confirmed = state.markDone(SCIENCE);
    confirm.answer(true);
    await confirmed;
    expect((fetchMock.mock.calls as unknown as [string][]).some(([url]) => url.endsWith("/done"))).toBe(true);
    expect(state.narrative?.status).toBe("EDITOR_REVIEW");
  });

  it("takes the progress from the server, which counts the subjects the person does not see", async () => {
    mockApi({
      [classNarrativePath(CLASS, MONTH)]: [ok(narrative({ status: "DRAFT", version: 1, sees_all: false, progress: { done: 2, total: 6, pending: [{ key: "english", name: "English", writers: ["Ayu"] }] } }))],
      [classReportOverviewPath(CLASS, MONTH)]: [overview],
      [classNarrativeReviewsPath(CLASS, MONTH)]: [ok([])],
      [classNarrativesPath(CLASS)]: [ok([])],
    });
    const state = new ClassNarrativeState(CLASS, MONTH);
    await state.load();
    expect(state.progress).toEqual({ done: 2, total: 6, pending: [{ key: "english", name: "English", writers: ["Ayu"] }] });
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
    expect(state.doneProblems(SCIENCE)).toEqual(["NO_OBJECTIVES"]);
    expect(state.canMarkDone(SCIENCE)).toBe(false);
    // With an objective, the students still need a level at it.
    state.setFocus(SCIENCE, "Plants.");
    state.addObjective(SCIENCE);
    state.setObjective(SCIENCE, state.draft(SCIENCE).objectives[0]!.id, "Name the parts");
    expect(state.doneProblems(SCIENCE)).toEqual(["LEVELS_MISSING"]);
    state.setEveryone(SCIENCE, state.draft(SCIENCE).objectives[0]!.id, 2);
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
      [classNarrativeSummaryPath(CLASS, MONTH)]: [ok(narrative({ status: "DRAFT", version: 1, summary: summary(1, false, [1, 2, 3].map((level) => ({ level, is_rest: level === 2, student_ids: level === 2 ? [] : [level === 1 ? ANA : BUDI], texts: words }))) }))],
      [classNarrativeSummaryDonePath(CLASS, MONTH)]: [ok(true)],
    });
    const state = new ClassNarrativeState(CLASS, MONTH);
    await state.load();
    expect(state.progress).toEqual({ done: 0, total: 2, pending: [] });
    expect(state.doneProblems(SUMMARY_KEY)).toEqual(["NO_FOCUS", "STUDENTS_LEFT_OUT"]);
    state.setFocus(SUMMARY_KEY, "  This month.  ");
    expect(state.canSave(SUMMARY_KEY)).toBe(true);
    expect(state.canSave(SUMMARY_KEY, 1)).toBe(false);
    state.setRest(SUMMARY_KEY, 2, true);
    state.setStudents(SUMMARY_KEY, 1, [ANA]);
    state.setStudents(SUMMARY_KEY, 3, [BUDI]);
    expect(state.canSave(SUMMARY_KEY, 1)).toBe(true);
    for (const level of [1, 2, 3]) for (const [part, text] of Object.entries(words)) state.setText(SUMMARY_KEY, level, part as NarrativePart, text);
    expect(state.canSave(SUMMARY_KEY)).toBe(true);
    await state.save(SUMMARY_KEY);
    const put = (fetchMock.mock.calls as unknown as [string, RequestInit | undefined][]).find(([url, init]) => init?.method === "PUT" && url.endsWith("/narrative/summary"))!;
    expect(JSON.parse(String(put[1]!.body))).toEqual({ expected_version: 0, focus_general: "This month.", groups: [{ level: 1, is_rest: false, student_ids: [ANA], texts: words }, { level: 2, is_rest: true, student_ids: [], texts: words }, { level: 3, is_rest: false, student_ids: [BUDI], texts: words }] });
    expect(state.doneProblems(SUMMARY_KEY)).toEqual([]);
    expect(state.canMarkDone(SUMMARY_KEY)).toBe(true);
    await state.markDone(SUMMARY_KEY);
    expect((fetchMock.mock.calls as unknown as [string][]).some(([url]) => String(url).endsWith("/narrative/summary/done"))).toBe(true);
  });

  it("applies Everyone to the draft at once and summarises the moves for Save", () => {
    const state = summaryState();
    state.setStudents(SUMMARY_KEY, 1, [ANA]);
    state.setStudents(SUMMARY_KEY, 2, [BUDI]);
    state.setSummaryScope(3, true);
    expect(state.draft(SUMMARY_KEY).groups.map((group) => ({ level: group.level, everyone: group.is_rest, students: group.student_ids }))).toEqual([
      { level: 1, everyone: false, students: [] },
      { level: 2, everyone: false, students: [] },
      { level: 3, everyone: true, students: [] },
    ]);
    // The baseline had no assignment yet, so initial placement is not called a move.
    expect(state.summaryMoveConfirmation()).toBeNull();
  });

  it("moves a student out of Everyone in the draft without interrupting selection", () => {
    const state = summaryState();
    state.setSummaryScope(3, true);
    state.setSummaryStudents(2, [ANA]);
    expect(state.draft(SUMMARY_KEY).groups.map((group) => ({ level: group.level, everyone: group.is_rest, students: group.student_ids }))).toEqual([
      { level: 1, everyone: false, students: [] },
      { level: 2, everyone: false, students: [ANA] },
      { level: 3, everyone: false, students: [BUDI] },
    ]);
  });

  it("turns Selected Students back into Everyone when all students are checked", () => {
    const state = summaryState();
    state.setSummaryScope(3, true);
    state.setSummaryStudents(2, [ANA]);
    state.setSummaryStudents(2, [ANA, BUDI]);
    expect(state.draft(SUMMARY_KEY).groups.map((group) => ({ level: group.level, everyone: group.is_rest, students: group.student_ids }))).toEqual([
      { level: 1, everyone: false, students: [] },
      { level: 2, everyone: true, students: [] },
      { level: 3, everyone: false, students: [] },
    ]);
  });

  it("can move a student again after Everyone has already become Selected Students", () => {
    const state = summaryState();
    state.setSummaryScope(1, true);
    state.setSummaryStudents(2, [ANA]);

    expect(state.summaryStudentOptions(3)).toEqual([
      { value: ANA, label: "Ana Lestari", hint: "Level 2" },
      { value: BUDI, label: "Budi Santoso", hint: "Level 1" },
    ]);
    state.setSummaryStudents(3, [BUDI]);
    expect(state.draft(SUMMARY_KEY).groups.map((group) => ({ level: group.level, students: group.student_ids }))).toEqual([
      { level: 1, students: [] },
      { level: 2, students: [ANA] },
      { level: 3, students: [BUDI] },
    ]);
  });

  it("asks once at Save for all moves, keeps the draft on Cancel, then saves after confirmation", async () => {
    const words = { highlights: "h", areas_of_growth: "a", goals_next_month: "g", classroom_support: "c", parental_support: "p", closing: "x" };
    const groups = [{ level: 1, is_rest: false, student_ids: [ANA], texts: words }, { level: 2, is_rest: false, student_ids: [BUDI], texts: words }, { level: 3, is_rest: false, student_ids: [], texts: words }];
    const summary = { version: 1, focus_general: "Focus.", done: false, can_reopen: false, has_writer: true, writers: [], can_write: true, groups };
    const saved = { ...summary, version: 2, groups: [{ ...groups[0], student_ids: [] }, { ...groups[1], student_ids: [] }, { ...groups[2], student_ids: [ANA, BUDI] }] };
    const fetchMock = mockApi({
      [classNarrativePath(CLASS, MONTH)]: [ok(narrative({ status: "DRAFT", version: 1, summary }))],
      [classReportOverviewPath(CLASS, MONTH)]: [overview],
      [classNarrativeReviewsPath(CLASS, MONTH)]: [ok([])],
      [classNarrativesPath(CLASS)]: [ok([])],
      [classNarrativeSummaryPath(CLASS, MONTH)]: [ok(narrative({ status: "DRAFT", version: 1, summary: saved }))],
    });
    const state = new ClassNarrativeState(CLASS, MONTH);
    await state.load();
    state.setSummaryStudents(3, [ANA, BUDI]);
    expect(confirm.request).toBeNull();

    const cancelled = state.save(SUMMARY_KEY, 3);
    expect(confirm.request?.title).toBe("Save Student Moves?");
    expect(confirm.request?.message).toContain("Level 1 -> Level 3\nAna Lestari");
    expect(confirm.request?.message).toContain("Level 2 -> Level 3\nBudi Santoso");
    confirm.answer(false);
    await cancelled;
    expect(state.draft(SUMMARY_KEY).groups[2]!).toMatchObject({ is_rest: true, student_ids: [] });
    expect((fetchMock.mock.calls as unknown as [string, RequestInit | undefined][]).some(([url, init]) => url.endsWith("/narrative/summary") && init?.method === "PUT")).toBe(false);

    const confirmed = state.save(SUMMARY_KEY, 3);
    confirm.answer(true);
    await confirmed;
    expect((fetchMock.mock.calls as unknown as [string, RequestInit | undefined][]).some(([url, init]) => url.endsWith("/narrative/summary") && init?.method === "PUT")).toBe(true);
  });

});

describe("the revision points an editor saved", () => {
  const inReview = (version: number) => ok(narrative({ status: "EDITOR_REVIEW", version, can_decide: true }));
  const routes = (...narratives: ReturnType<typeof ok>[]) => ({
    [classNarrativePath(CLASS, MONTH)]: narratives,
    [classReportOverviewPath(CLASS, MONTH)]: [overview],
    [classNarrativeReviewsPath(CLASS, MONTH)]: [ok([])],
    [classNarrativesPath(CLASS)]: [ok([])],
    [classNarrativeDecisionPath(CLASS, MONTH)]: [ok(null)],
  });
  const savePoint = async (state: ClassNarrativeState, comment: string) => {
    state.openRevision({ scope: "SUBJECT", subject_id: SCIENCE });
    state.setComment(comment);
    state.saveRevisionDraft();
  };

  afterEach(() => localStorage.clear());

  it("stays after a reload of the same version, and can be removed one by one", async () => {
    localStorage.clear();
    mockApi(routes(inReview(2)));
    const first = new ClassNarrativeState(CLASS, MONTH);
    await first.load();
    await savePoint(first, "Name the plants.");
    await savePoint(first, "Shorter sentences.");

    const again = new ClassNarrativeState(CLASS, MONTH);
    await again.load();
    expect(again.revisionItems.map((item) => item.comment)).toEqual(["Name the plants.", "Shorter sentences."]);

    again.removeRevision(0);
    const third = new ClassNarrativeState(CLASS, MONTH);
    await third.load();
    expect(third.revisionItems.map((item) => item.comment)).toEqual(["Shorter sentences."]);
  });

  it("is dropped, with a word to the editor, once the narrative moved to another version", async () => {
    localStorage.clear();
    mockApi(routes(inReview(2), inReview(3)));
    const first = new ClassNarrativeState(CLASS, MONTH);
    await first.load();
    await savePoint(first, "Name the plants.");

    const later = new ClassNarrativeState(CLASS, MONTH);
    await later.load();
    expect(later.revisionItems).toEqual([]);
    expect(toast.items.map((item) => item.message)).toContain("The narrative changed since you wrote your revision points, so they were cleared.");
  });

  it("asks before Send, keeps the points when cancelled, and sends them once confirmed", async () => {
    localStorage.clear();
    const fetchMock = mockApi(routes(inReview(2)));
    const state = new ClassNarrativeState(CLASS, MONTH);
    await state.load();
    await savePoint(state, "Name the plants.");
    const decided = () => (fetchMock.mock.calls as unknown as [string, RequestInit?][]).filter(([url]) => url.endsWith("/decision"));

    const cancelled = state.approve();
    expect(confirm.request?.title).toBe("Send Revision Request?");
    expect(confirm.request?.message).toBe("1 revision point goes back to the teachers, and the narrative returns to them for changes.");
    expect(confirm.request?.confirmLabel).toBe("Send");
    confirm.answer(false);
    await cancelled;
    expect(decided()).toHaveLength(0);
    expect(state.revisionItems).toHaveLength(1);

    const confirmed = state.approve();
    confirm.answer(true);
    await confirmed;
    expect(decided()).toHaveLength(1);
    expect(JSON.parse(String(decided()[0]![1]?.body)).command).toBe("REQUEST_REVISION");
  });

  it("asks before Approve and sends nothing when cancelled", async () => {
    localStorage.clear();
    const fetchMock = mockApi(routes(inReview(2)));
    const state = new ClassNarrativeState(CLASS, MONTH);
    await state.load();

    const cancelled = state.approve();
    expect(confirm.request?.title).toBe("Approve Narrative?");
    expect(confirm.request?.confirmLabel).toBe("Approve");
    confirm.answer(false);
    await cancelled;
    expect((fetchMock.mock.calls as unknown as [string][]).some(([url]) => url.endsWith("/decision"))).toBe(false);
  });

  it("counts the points in the Send question", () => {
    expect([sendRevisionMessage(1), sendRevisionMessage(3)]).toEqual(["1 revision point goes back to the teachers, and the narrative returns to them for changes.", "3 revision points go back to the teachers, and the narrative returns to them for changes."]);
  });

  it("is cleared once the revision is sent", async () => {
    localStorage.clear();
    mockApi(routes(inReview(2)));
    const state = new ClassNarrativeState(CLASS, MONTH);
    await state.load();
    await savePoint(state, "Name the plants.");
    await state.requestRevision();

    expect(state.revisionItems).toEqual([]);
    expect(localStorage.length).toBe(0);
  });
});

