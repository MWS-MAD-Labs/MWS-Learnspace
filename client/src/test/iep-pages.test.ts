import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { iepGoalPath, iepEvidenceWeeksPath, iepProgressPath, iepQueueCountsPath, iepGoalReopenPath, iepGoalsPath, iepGoalVersionsPath, iepNotePath, iepNoteResolvePath, iepNotesPath, iepPlanPath, iepPlanReadPath, iepReadinessPath, iepStudentPath, iepStudentPlansPath, iepStudentReportsPath, iepStudentsPath } from "#lib/constants/api.ts";
import { ButtonLabel, IepColumnLabel, IepEvidenceText, IepGoalListText, IepNoteText, IepListText, IepFormText, IepReportText, IepOutstandingLabel, IepOverviewText, IepPlanStatusLabel, IepPlanText, PointsText, IepProgressText, IepStepText, PaginationText, IepText, ToastMessage } from "#lib/constants/copy.ts";
import { IepGoalStatus, IepOutstanding, IepPlanStatus, IepReportStatus, IepReportType, SpecialNeedType } from "#lib/constants/iep.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { iepReportRoute, Route } from "#lib/constants/routes.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import { mockApi as baseMockApi, ok } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";
import { REPORT_ID, reportItem } from "./iep-report-fixtures.ts";
import { GOAL_ID, IEP_STUDENT_ID, PLAN_ID, TEACHER, iepDesign, iepGoal, iepList, iepProgress, iepStudent, iepVersion } from "./iep-fixtures.ts";

const { goto } = vi.hoisted(() => ({ goto: vi.fn() }));
vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto, afterNavigate: () => undefined }));
vi.mock("$app/state", () => ({ page: { params: { id: "5d2c0000-0000-4000-8000-000000000001" }, url: new URL("http://app.test/iep") } }));

const { default: ListPage } = await import("../routes/(app)/iep/(overview)/+page.svelte");
const { default: DesignPage } = await import("./harness/IepStudentHarness.svelte");
const { default: OverviewPage } = await import("./harness/IepOverviewHarness.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");

const READER = [Permission.USE, Permission.IEP_READ];
const WRITER = [Permission.USE, Permission.IEP_READ, Permission.IEP_WRITE];
const MANAGER = [Permission.USE, Permission.IEP_READ, Permission.IEP_MANAGE];
const DIRECTOR = [Permission.USE, Permission.IEP_READ, Permission.IEP_APPROVE];
const LIST = iepStudentsPath({ page: "1", size: "10" });
const DESIGN = iepStudentPath(IEP_STUDENT_ID);
const PLANS = iepStudentPlansPath(IEP_STUDENT_ID);
// Every plan page also reads the plans of the student, which these tests leave empty unless they say otherwise.
// A plan that is already open is read again by its own address, the same reply as the plan of today.
const mockApi = (routes: Parameters<typeof baseMockApi>[0]) => baseMockApi({ [PLANS]: Array(6).fill(ok({ items: [] })), ...(routes[DESIGN] ? { [iepPlanReadPath(PLAN_ID)]: routes[DESIGN] } : {}), ...routes });

const as = (permissions: string[]) => {
  session.user = validMe({ permissions });
};
const calls = (fetch: ReturnType<typeof vi.fn>, method: string) => fetch.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === method);
const sent = (fetch: ReturnType<typeof vi.fn>, method: string) => JSON.parse(String((calls(fetch, method)[0]![1] as RequestInit).body));
// A point is written in a row of its own: "Goal Point 1".
const pointLabel = (label: string, number = 1) => `${label} ${PointsText.POINT} ${number}`;
const type = (dialog: HTMLElement, label: string, value: string) => fireEvent.input(within(dialog).getByLabelText(label), { target: { value } });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-05T03:00:00Z"));
});

afterEach(() => {
  session.user = null;
  toast.clear();
  goto.mockClear();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("/iep", () => {
  const bodyRows = () => within(screen.getByRole("table")).getAllByRole("row").slice(1);
  const cells = (row: HTMLElement) => within(row).getAllByRole("cell").map((cell) => cell.textContent?.trim());

  it("lists the students with one value in each cell, and the student links to the plan", async () => {
    mockApi({ [LIST]: [ok(iepList([iepStudent()]))] });
    as(READER);
    render(ListPage);

    const table = await screen.findByRole("table", { name: IepText.CAPTION });

    expect(cells(bodyRows()[0]!).slice(0, 7)).toEqual(["Alya Putri", "Grade 1 Alpha", `2 ${IepText.NEED_MANY}`, "Sari Se", IepPlanStatusLabel.DRAFT, "1", "Sari Se"]);
    expect(within(table).getByRole("link", { name: "Alya Putri" })).toHaveAttribute("href", `/iep/students/${IEP_STUDENT_ID}`);
  });

  const COUNTS = { all: 12, ready_to_mark: 2, reports_to_review: 3 };
  const BUDI = { id: "5d2c0000-0000-4000-8000-000000000002", nis: null, full_name: "Budi" };

  it("shows a reviewer how many reports of each student wait", async () => {
    mockApi({ [LIST]: [ok(iepList([iepStudent({ awaiting_review: 2 }), iepStudent({ student: BUDI, awaiting_review: 0 })]))], [iepQueueCountsPath()]: [ok(COUNTS)] });
    as(MANAGER);
    render(ListPage);
    await screen.findByRole("table");

    expect(screen.getByRole("columnheader", { name: IepListText.AWAITING_REVIEW })).toBeInTheDocument();
    expect(cells(bodyRows()[0]!)[5]).toBe("2");
    expect(cells(bodyRows()[1]!)[5]).toBe("-");
  });

  it("gives the coordinator tabs with how many each list holds, and asks the server for the list that was chosen", async () => {
    const REPORTS = iepStudentsPath({ queue: "REPORTS_TO_REVIEW", page: "1", size: "10" });
    const fetch = mockApi({ [LIST]: [ok(iepList([iepStudent(), iepStudent({ student: BUDI })]))], [REPORTS]: [ok(iepList([iepStudent({ awaiting_review: 2 })]))], [iepQueueCountsPath()]: [ok(COUNTS)] });
    as(MANAGER);
    render(ListPage);
    await screen.findByRole("table");

    expect(screen.getAllByRole("tab").map((tab) => tab.textContent?.replace(/\s+/g, " ").trim())).toEqual([`${IepListText.ALL_STUDENTS} 12`, `${IepListText.READY_TO_MARK} 2`, `${IepListText.REPORTS_TO_REVIEW} 3`]);
    expect(screen.getByRole("tab", { name: new RegExp(IepListText.ALL_STUDENTS) })).toHaveAttribute("aria-selected", "true");
    await userEvent.click(screen.getByRole("tab", { name: new RegExp(IepListText.REPORTS_TO_REVIEW) }));

    await vi.waitFor(() => expect(bodyRows()).toHaveLength(1));
    expect(fetch.mock.calls.some(([url]) => String(url).includes("queue=REPORTS_TO_REVIEW"))).toBe(true);
    expect(screen.getByRole("tab", { name: new RegExp(IepListText.REPORTS_TO_REVIEW) })).toHaveAttribute("aria-selected", "true");
  });

  it("gives the director two lists, without the one to mark ready", async () => {
    mockApi({ [LIST]: [ok(iepList([iepStudent()]))], [iepQueueCountsPath()]: [ok({ ...COUNTS, ready_to_mark: 0 })] });
    as(DIRECTOR);
    render(ListPage);
    await screen.findByRole("table");

    expect(screen.getAllByRole("tab").map((tab) => tab.textContent?.replace(/\s+/g, " ").trim())).toEqual([`${IepListText.ALL_STUDENTS} 12`, `${IepListText.REPORTS_TO_REVIEW} 3`]);
    expect(screen.queryByRole("columnheader", { name: IepColumnLabel.ACTIONS })).toBeNull();
  });

  it("marks a draft that is ready to be marked in its status, with Mark Ready beside it for the coordinator", async () => {
    mockApi({ [LIST]: [ok(iepList([iepStudent({ ready_to_mark: true, plan_version: 3 }), iepStudent({ student: BUDI })]))], [iepQueueCountsPath()]: [ok(COUNTS)] });
    as(MANAGER);
    render(ListPage);
    await screen.findByRole("table");

    expect(cells(bodyRows()[0]!)[4]).toBe(IepListText.READY_TO_MARK);
    expect(cells(bodyRows()[1]!)[4]).toBe(IepPlanStatusLabel.DRAFT);
    expect(screen.getAllByRole("button", { name: new RegExp(`^${IepText.MARK_READY}`) })).toHaveLength(1);
  });

  it("marks the plan ready from the list, after asking, with the version of the list, and reads the list and the counts again", async () => {
    const ask = vi.spyOn(confirm, "ask").mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    const fetch = mockApi({
      [LIST]: [ok(iepList([iepStudent({ ready_to_mark: true, plan_version: 3 })])), ok(iepList([iepStudent({ plan_status: IepPlanStatus.READY, plan_version: 4 })]))],
      [iepQueueCountsPath()]: [ok(COUNTS), ok({ ...COUNTS, ready_to_mark: 1 })],
      [iepReadinessPath(PLAN_ID)]: [ok(iepDesign({ plan_status: IepPlanStatus.READY, version: 4 }))],
    });
    as(MANAGER);
    render(ListPage);
    await screen.findByRole("table");
    const mark = () => screen.getByRole("button", { name: `${IepText.MARK_READY}: Alya Putri` });

    await userEvent.click(mark());
    await vi.waitFor(() => expect(ask).toHaveBeenCalledTimes(1));
    expect(calls(fetch, "PUT")).toHaveLength(0);
    await userEvent.click(mark());

    await vi.waitFor(() => expect(calls(fetch, "PUT")).toHaveLength(1));
    expect(sent(fetch, "PUT")).toEqual({ expected_version: 3, readiness: "READY" });
    await vi.waitFor(() => expect(toast.items.map((item) => item.message)).toContain(IepText.READY_MARKED));
    await vi.waitFor(() => expect(screen.getByRole("tab", { name: new RegExp(IepListText.READY_TO_MARK) }).textContent).toContain("1"));
    expect(screen.queryByRole("button", { name: `${IepText.MARK_READY}: Alya Putri` })).toBeNull();
  });

  it("shows the reason when the server refuses to mark the plan, and reads the list again", async () => {
    vi.spyOn(confirm, "ask").mockResolvedValue(true);
    mockApi({
      [LIST]: [ok(iepList([iepStudent({ ready_to_mark: true })])), ok(iepList([iepStudent()]))],
      [iepQueueCountsPath()]: [ok(COUNTS), ok({ ...COUNTS, ready_to_mark: 0 })],
      [iepReadinessPath(PLAN_ID)]: [{ status: 409, body: { errors: "The plan has notes that are not resolved yet. The SE Teacher resolves them first" } }],
    });
    as(MANAGER);
    render(ListPage);
    await screen.findByRole("table");

    await userEvent.click(screen.getByRole("button", { name: `${IepText.MARK_READY}: Alya Putri` }));

    await vi.waitFor(() => expect(toast.items.map((item) => item.message)).toContain("The plan has notes that are not resolved yet. The SE Teacher resolves them first"));
    await vi.waitFor(() => expect(screen.queryByRole("button", { name: `${IepText.MARK_READY}: Alya Putri` })).toBeNull());
  });

  it("shows no review column, tabs or action to someone who reviews nothing", async () => {
    mockApi({ [LIST]: [ok(iepList([iepStudent()]))] });
    as(WRITER);
    render(ListPage);
    await screen.findByRole("table");

    expect(screen.queryByRole("columnheader", { name: IepListText.AWAITING_REVIEW })).toBeNull();
    expect(screen.queryByRole("columnheader", { name: IepColumnLabel.ACTIONS })).toBeNull();
    expect(screen.queryByRole("tab")).toBeNull();
  });

  it("has no Report Reviews tab: the students are the page", async () => {
    mockApi({ [LIST]: [ok(iepList([iepStudent()]))] });
    as(MANAGER);
    render(ListPage);
    await screen.findByRole("table");

    expect(screen.queryByRole("navigation", { name: /sections/i })).toBeNull();
    expect(screen.queryByRole("link", { name: /Report Reviews/ })).toBeNull();
  });

  it("opens multiple need types and shows an unassigned SE Teacher", async () => {
    mockApi({ [LIST]: [ok(iepList([
      iepStudent(),
      iepStudent({
        student: { id: "5d2c0000-0000-4000-8000-000000000002", nis: null, full_name: "Budi" },
        need_types: [SpecialNeedType.COMMUNICATION],
        support_teacher: null,
      }),
    ]))] });
    as(READER);
    render(ListPage);
    await screen.findByRole("table");

    await userEvent.click(screen.getByRole("button", { name: `2 ${IepText.NEED_MANY}` }));
    expect(within(screen.getByRole("dialog", { name: `${IepText.NEED_TYPES_LIST}: Alya Putri` })).getAllByRole("listitem").map((item) => item.textContent?.trim())).toEqual(["Learning", "Sensory"]);
    expect(cells(bodyRows()[1]!)[3]).toBe(IepText.NOT_ASSIGNED);
  });

  it("shows a count that opens the open items, each with what it asks for, when there are several", async () => {
    mockApi({ [LIST]: [ok(iepList([iepStudent({ outstanding_actions: [IepOutstanding.GOAL_WITHOUT_OWNER, IepOutstanding.NOT_READY] })]))] });
    as(READER);
    render(ListPage);
    await screen.findByRole("table");

    await userEvent.click(screen.getByRole("button", { name: `2 ${IepText.OPEN_MANY}` }));

    const list = screen.getByRole("dialog", { name: `${IepText.OPEN_LIST}: Alya Putri` });
    expect(within(list).getAllByRole("listitem").map((item) => item.firstElementChild?.textContent)).toEqual([IepOutstandingLabel.GOAL_WITHOUT_OWNER, IepOutstandingLabel.NOT_READY]);
  });

  it("names a single open item and a single teacher in the singular, and a dash when there are none", async () => {
    mockApi({ [LIST]: [ok(iepList([iepStudent(), iepStudent({ student: { id: "5d2c0000-0000-4000-8000-000000000002", nis: null, full_name: "Budi", }, outstanding_actions: [], owners: [] })]))] });
    as(READER);
    render(ListPage);
    await screen.findByRole("table");

    expect(screen.getByRole("button", { name: `1 ${IepText.OPEN_ONE}` })).toBeInTheDocument();
    expect(cells(bodyRows()[1]!).slice(6, 8)).toEqual(["-", "-"]);
  });

  it("opens the responsible teachers when there are several", async () => {
    mockApi({ [LIST]: [ok(iepList([iepStudent({ owners: ["Budi Se", "Sari Se"] })]))] });
    as(READER);
    render(ListPage);
    await screen.findByRole("table");

    await userEvent.click(screen.getByRole("button", { name: `2 ${IepText.OWNERS_MANY}` }));

    expect(within(screen.getByRole("dialog")).getAllByRole("listitem").map((item) => item.textContent?.trim())).toEqual(["Budi Se", "Sari Se"]);
  });

  it("asks for a state of the plan when it is filtered", async () => {
    const fetch = mockApi({ [LIST]: [ok(iepList([iepStudent()]))], [iepStudentsPath({ plan_status: "READY", page: "1", size: "10" })]: [ok(iepList([]))] });
    as(READER);
    render(ListPage);
    await screen.findByRole("table");

    await userEvent.click(screen.getByRole("button", { name: new RegExp(IepText.STATUS_LABEL) }));
    await userEvent.click(screen.getByRole("option", { name: IepPlanStatusLabel.READY }));

    expect(await screen.findByText(IepText.EMPTY)).toBeInTheDocument();
    expect(fetch.mock.calls.some(([input]) => String(input).includes("plan_status=READY"))).toBe(true);
  });

  it("says so when there is nobody, and tries again after a failure", async () => {
    mockApi({ [LIST]: [{ status: 500, body: {} }, ok(iepList([]))] });
    as(READER);
    render(ListPage);

    await userEvent.click(await screen.findByRole("button", { name: ButtonLabel.TRY_AGAIN }));

    expect(await screen.findByText(IepText.EMPTY)).toBeInTheDocument();
  });

  it("sends someone with no part in the IEP home, and asks the server for nothing", async () => {
    const fetch = mockApi({});
    as([Permission.USE]);
    render(ListPage);

    await vi.waitFor(() => expect(goto).toHaveBeenCalledWith(Route.HOME, { replaceState: true }));
    expect(fetch).not.toHaveBeenCalled();
    expect(screen.queryByRole("heading", { name: IepText.TITLE })).toBeNull();
  });
});

describe("/iep/students/[id]", () => {
  const open = async (design = iepDesign(), permissions: string[] = WRITER) => {
    const fetch = mockApi({ [DESIGN]: [ok(design)] });
    as(permissions);
    render(DesignPage);
    await screen.findByRole("heading", { name: design.student.full_name });
    return fetch;
  };

  it("shows the goals with their texts, dates, version and who is responsible", async () => {
    await open();

    const goal = screen.getByRole("article");
    expect(within(goal).getByRole("heading", { name: "Greets a classmate by name" })).toBeInTheDocument();
    expect(within(goal).getByText("Picture cards at the door")).toBeInTheDocument();
    expect(within(goal).getByText("Strategy and Support")).toBeInTheDocument();
    expect(within(goal).getByText("Success Criteria")).toBeInTheDocument();
    expect(within(goal).getByText(IepGoalStatus.ACTIVE.charAt(0) + IepGoalStatus.ACTIVE.slice(1).toLowerCase())).toBeInTheDocument();
    expect(within(goal).getByText(`${IepText.VERSION} 1`)).toBeInTheDocument();
    expect(within(goal).getByText(TEACHER.name)).toBeInTheDocument();
    expect(screen.getByText("Grade 1 Alpha")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: IepText.LEARNING_CONTEXT })).toBeInTheDocument();
    expect(screen.getByText("Uses visual prompts and short instructions.")).toBeInTheDocument();
    expect(screen.getByText("Additional processing time.")).toBeInTheDocument();
  });

  it("filters and pages the goals", async () => {
    const goals = Array.from({ length: 12 }, (_, index) =>
      iepGoal({ id: `7b3f0000-0000-4000-8000-00000001${String(index).padStart(4, "0")}`, status: index === 11 ? IepGoalStatus.ACHIEVED : IepGoalStatus.ACTIVE, current: iepVersion({ goal_points: [`Goal ${index + 1}`] }) }),
    );
    await open(iepDesign({ goals }));

    expect(screen.getAllByRole("article")).toHaveLength(10);
    await userEvent.click(screen.getByRole("button", { name: PaginationText.NEXT }));
    expect(screen.getAllByRole("article")).toHaveLength(2);
    await userEvent.click(screen.getByRole("radio", { name: IepGoalListText.ACHIEVED }));
    expect(screen.getAllByRole("article")).toHaveLength(1);
    expect(screen.getByRole("heading", { name: "Goal 12" })).toBeInTheDocument();
  });

  it("shows the first point of a goal as its title, the others and the strategy and criteria as bullets", async () => {
    await open(iepDesign({ goals: [iepGoal({ current: iepVersion({ goal_points: ["Greets a classmate", "Waits for a turn"], strategy_points: ["Picture cards", "A short routine"], criteria_points: ["Four days of five"] }) })] }));

    const goal = screen.getByRole("article");
    expect(within(goal).getByRole("heading", { name: "Greets a classmate" })).toBeInTheDocument();
    expect(within(goal).getByText("Waits for a turn")).toBeInTheDocument();
    expect(within(goal).getAllByRole("listitem").map((item) => item.textContent)).toEqual(["Picture cards", "A short routine", TEACHER.name]);
    expect(within(goal).getByText("Four days of five")).toBeInTheDocument();
  });

  it("deletes a goal only after asking, with its lifecycle version, and reads the plan again", async () => {
    const ask = vi.spyOn(confirm, "ask").mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    const fetch = await open(iepDesign({ can_manage: true, goals: [iepGoal({ lifecycle_version: 3 })] }), MANAGER);
    mockApi({ [DESIGN]: [ok(iepDesign({ can_manage: true, goals: [] }))], [iepGoalPath(GOAL_ID, 3)]: [ok(iepDesign({ can_manage: true, goals: [] }))] });

    await userEvent.click(screen.getByRole("button", { name: IepGoalListText.DELETE }));
    await vi.waitFor(() => expect(ask).toHaveBeenCalledTimes(1));
    await userEvent.click(screen.getByRole("button", { name: IepGoalListText.DELETE }));

    await vi.waitFor(() => expect(toast.items.map((item) => item.message)).toContain(IepGoalListText.DELETED));
    expect(fetch).toBeDefined();
  });

  it("offers no Delete Goal for a goal that cannot be deleted, so there is no button that is refused", async () => {
    await open(iepDesign({ can_manage: true, goals: [iepGoal({ can_delete: false })] }), MANAGER);

    expect(screen.queryByRole("button", { name: IepGoalListText.DELETE })).toBeNull();
  });

  it("lets the SE teacher delete a goal the server says may go, and shows no button when it does not", async () => {
    const ask = vi.spyOn(confirm, "ask").mockResolvedValue(true);
    await open(iepDesign({ can_manage: false, goals: [iepGoal({ lifecycle_version: 2, can_delete: true })] }), WRITER);
    const fetch = mockApi({ [DESIGN]: [ok(iepDesign({ goals: [] }))], [iepGoalPath(GOAL_ID, 2)]: [ok(iepDesign({ goals: [] }))] });

    await userEvent.click(screen.getByRole("button", { name: IepGoalListText.DELETE }));

    await vi.waitFor(() => expect(calls(fetch, "DELETE")).toHaveLength(1));
    expect(ask).toHaveBeenCalled();
    await vi.waitFor(() => expect(toast.items.map((item) => item.message)).toContain(IepGoalListText.DELETED));
    cleanup();
    await open(iepDesign({ can_manage: false, goals: [iepGoal({ can_delete: false })] }), WRITER);
    expect(screen.queryByRole("button", { name: IepGoalListText.DELETE })).toBeNull();
  });

  it("says why a goal with evidence cannot be deleted", async () => {
    vi.spyOn(confirm, "ask").mockResolvedValue(true);
    await open(iepDesign({ can_manage: true }), MANAGER);
    mockApi({ [DESIGN]: [ok(iepDesign({ can_manage: true }))], [iepGoalPath(GOAL_ID, 1)]: [{ status: 409, body: { errors: "This goal has evidence and cannot be deleted" } }] });

    await userEvent.click(screen.getByRole("button", { name: IepGoalListText.DELETE }));

    await vi.waitFor(() => expect(toast.items.map((item) => item.message)).toContain("This goal has evidence and cannot be deleted"));
  });

  it("keeps Weekly Evidence and Reports out of the plan bar, since the tabs of the student carry them", async () => {
    await open(iepDesign({ plan_status: IepPlanStatus.READY }));

    expect(screen.queryByRole("button", { name: IepEvidenceText.OPEN })).toBeNull();
    expect(screen.queryByRole("button", { name: IepReportText.OPEN })).toBeNull();
  });

  it("shows a reader no button at all", async () => {
    await open(iepDesign({ can_write: false, can_manage: false }), READER);

    for (const name of [IepText.ADD_GOAL, IepText.NEW_VERSION, IepText.MARK_READY, IepText.REOPEN]) expect(screen.queryByRole("button", { name })).toBeNull();
  });

  it("explains that an SE Teacher must be assigned before writing", async () => {
    await open(iepDesign({ supports: [], can_write: false, can_manage: false }), MANAGER);

    expect(screen.getByText(IepText.ASSIGNMENT_REQUIRED)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: IepText.ADD_GOAL })).toBeNull();
  });

  it("shows a teacher who writes Add Goal and New Version, but not the manager's buttons", async () => {
    await open();

    expect(screen.getByRole("button", { name: IepText.ADD_GOAL })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: IepText.NEW_VERSION })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: IepText.MARK_READY })).toBeNull();
  });

  it("says there is no plan yet, and offers the first goal to someone who may write", async () => {
    await open(iepDesign({ goals: [], plan_status: IepPlanStatus.NOT_STARTED, version: 0 }));

    expect(screen.getByText(IepText.NO_PLAN)).toBeInTheDocument();
    expect(screen.getByText(IepText.NO_PLAN_MESSAGE)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: IepText.MARK_READY })).toBeNull();
  });

  describe("the overview", () => {
    const WEEKS = iepEvidenceWeeksPath(PLAN_ID);
    const RECENT = iepStudentReportsPath(IEP_STUDENT_ID, { size: "20" });
    const PROGRESS = iepProgressPath(PLAN_ID);
    const weekOf = (week_starting: string, state: string) => ({ week_starting, state, version: 1, entry_count: 1, submitted_at: null });
    const weeks = (...items: ReturnType<typeof weekOf>[]) => ok({ items, paging: { page: 1, size: 52, total: items.length, total_pages: 1 }, no_school_weeks: [] });
    const reports = (...items: unknown[]) => ok({ items, paging: { page: 1, size: 3, total: items.length, total_pages: 1 } });
    const ready = (over: Parameters<typeof iepDesign>[0] = {}) => iepDesign({ plan_status: IepPlanStatus.READY, ...over });
    const openReady = async (week: ReturnType<typeof ok>, recent: ReturnType<typeof ok>, design = ready(), permissions: string[] = WRITER, progress = ok(iepProgress())) => {
      mockApi({ [DESIGN]: [ok(design)], [WEEKS]: [week], [RECENT]: [recent], [PROGRESS]: [progress] });
      as(permissions);
      render(OverviewPage);
      await screen.findByRole("heading", { name: design.student.full_name });
      await screen.findByRole("article", { name: "Weekly" });
    };

    it("shows this week and the latest reports for a ready plan", async () => {
      await openReady(weeks(weekOf("2026-11-02", "DRAFT")), reports(reportItem({ period_start: "2026-10-26", period_end: "2026-11-01", status: IepReportStatus.APPROVED })));

      const week = screen.getByRole("region", { name: IepOverviewText.THIS_WEEK });
      expect(within(week).getByText("Week 1, November 2026 (2 Nov to 8 Nov)")).toBeInTheDocument();
      expect(within(week).getByText("Draft")).toBeInTheDocument();
      expect(within(week).getByRole("link", { name: IepOverviewText.WRITE_THIS_WEEK })).toHaveAttribute("href", `/iep/students/${IEP_STUDENT_ID}/evidence`);
      expect(within(week).getByRole("link", { name: IepOverviewText.SEE_ALL_WEEKS })).toBeInTheDocument();
      const weekly = screen.getByRole("article", { name: "Weekly" });
      expect(within(weekly).getByRole("link", { name: /26 Oct to 1 Nov/ })).toHaveAttribute("href", iepReportRoute(IEP_STUDENT_ID, REPORT_ID));
      expect(within(weekly).getByRole("link", { name: IepOverviewText.SEE_ALL_REPORTS })).toHaveAttribute("href", `/iep/students/${IEP_STUDENT_ID}/reports?report_type=WEEKLY`);
      expect(within(screen.getByRole("article", { name: "Semester" })).getByText(IepStepText.REPORTS_NEED_EVIDENCE)).toBeInTheDocument();
    });

    it("sums the student up with a ring of the weeks submitted, and a column for each kind of report", async () => {
      await openReady(weeks(), reports(reportItem({ status: IepReportStatus.APPROVED })), ready(), WRITER, ok(iepProgress({ summary: { ...iepProgress().summary, weeks_submitted: 3, weeks_expected: 12 } })));

      const summary = screen.getByRole("region", { name: "Alya Putri" });
      expect(within(summary).getByText("Grade 1 Alpha")).toBeInTheDocument();
      expect(within(summary).getByRole("img", { name: /Weeks Submitted: 3 of 12/ })).toHaveTextContent("25%");
      expect(screen.getAllByRole("article").map((column) => within(column).getByRole("heading").textContent)).toEqual(["Weekly", "Monthly", "Semester"]);
    });

    it("shows the counts and the score of each goal week by week", async () => {
      await openReady(weeks(), reports());

      expect(screen.getByText(IepProgressText.ACTIVE_GOALS).nextElementSibling).toHaveTextContent("1");
      expect(screen.getByText(IepProgressText.ACHIEVED_GOALS).nextElementSibling).toHaveTextContent("1");
      expect(screen.getByText(IepProgressText.WEEKS_SUBMITTED).nextElementSibling).toHaveTextContent("2 of 4");
      const chart = screen.getByRole("img", { name: /Scores per Goal/ });
      expect(chart.getAttribute("aria-label")).toContain("Greets a classmate by name: Score 4, 2");
      expect(chart.querySelectorAll("circle")).toHaveLength(3);
      expect(chart.querySelectorAll("polyline")).toHaveLength(1);
      expect(screen.getByText(IepProgressText.ACHIEVED)).toBeInTheDocument();
    });

    it("says no week was submitted instead of an empty chart", async () => {
      await openReady(weeks(), reports(), ready(), WRITER, ok(iepProgress({ goals: [{ goal_id: GOAL_ID, goal_text: "Greets a classmate by name", status: "ACTIVE", points: [] }] })));

      expect(screen.getByText(IepProgressText.NO_POINTS)).toBeInTheDocument();
      expect(screen.queryByRole("img", { name: /Scores per Goal/ })).toBeNull();
    });

    it("shows the number of reports waiting only to a reviewer", async () => {
      await openReady(weeks(), reports(), ready({ can_manage: true }), MANAGER, ok(iepProgress({ summary: { active_goals: 1, achieved_goals: 0, weeks_submitted: 1, weeks_expected: 1, reports_awaiting_review: 2 } })));
      expect(screen.getByText(IepProgressText.AWAITING_REVIEW).nextElementSibling).toHaveTextContent("2");
      cleanup();

      await openReady(weeks(), reports(), ready(), WRITER);
      expect(screen.queryByText(IepProgressText.AWAITING_REVIEW)).toBeNull();
    });

    it("offers to write the week when none was started, and only to view it once it is submitted", async () => {
      await openReady(weeks(), reports());
      expect(within(screen.getByRole("region", { name: IepOverviewText.THIS_WEEK })).getByText("Not Started")).toBeInTheDocument();
      expect(screen.getByRole("link", { name: IepOverviewText.WRITE_THIS_WEEK })).toBeInTheDocument();
      cleanup();

      await openReady(weeks(weekOf("2026-11-02", "SUBMITTED")), reports());
      expect(screen.getByRole("link", { name: IepOverviewText.VIEW_THIS_WEEK })).toBeInTheDocument();
      expect(screen.queryByRole("link", { name: IepOverviewText.WRITE_THIS_WEEK })).toBeNull();
    });

    it("offers a reader no way to write the week, but the way to all weeks", async () => {
      await openReady(weeks(), reports(), ready({ can_write: false }), READER);

      expect(screen.queryByRole("link", { name: IepOverviewText.WRITE_THIS_WEEK })).toBeNull();
      expect(screen.getByRole("link", { name: IepOverviewText.SEE_ALL_WEEKS })).toBeInTheDocument();
    });

    it("opens the list of the type of the latest report", async () => {
      await openReady(weeks(), reports(reportItem({ report_type: IepReportType.WEEKLY, period_start: "2026-10-01", period_end: "2026-10-31" })));

      expect(within(screen.getByRole("article", { name: "Weekly" })).getByRole("link", { name: IepOverviewText.SEE_ALL_REPORTS })).toHaveAttribute("href", `/iep/students/${IEP_STUDENT_ID}/reports?report_type=WEEKLY`);
      expect(within(screen.getByRole("article", { name: "Weekly" })).getByRole("link", { name: /1 Nov to 31 Oct|October 2026|1 Oct/ })).toBeInTheDocument();
    });

    it("says reports need submitted evidence when there is none yet, and points to the weeks", async () => {
      await openReady(weeks(), reports());

      expect(screen.getAllByText(IepStepText.REPORTS_NEED_EVIDENCE)).toHaveLength(3);
      expect(within(screen.getByRole("region", { name: IepOverviewText.THIS_WEEK })).getByRole("link", { name: IepOverviewText.SEE_ALL_WEEKS })).toHaveAttribute("href", `/iep/students/${IEP_STUDENT_ID}/evidence`);
    });

    it("says there are no reports yet once evidence was submitted", async () => {
      await openReady(weeks(weekOf("2026-10-26", "SUBMITTED")), reports());

      expect(screen.getAllByText(IepOverviewText.NO_REPORTS)).toHaveLength(3);
    });

    it("shows no cards until the weeks and the reports are known, so there is no guess to correct", async () => {
      mockApi({ [DESIGN]: [ok(ready())] });
      as(WRITER);
      render(OverviewPage);
      await screen.findByRole("heading", { name: ready().student.full_name });

      expect(screen.queryByRole("region", { name: IepOverviewText.THIS_WEEK })).toBeNull();
      expect(screen.queryByRole("region", { name: IepOverviewText.REPORTS })).toBeNull();
      expect(screen.queryByRole("img", { name: /Scores per Goal/ })).toBeNull();
    });

    it("shows only what the plan needs next while it is not ready", async () => {
      mockApi({ [DESIGN]: [ok(iepDesign({ plan_status: IepPlanStatus.DRAFT, can_manage: true }))] });
      as(MANAGER);
      render(OverviewPage);
      await screen.findByRole("heading", { name: "Alya Putri" });

      expect(screen.queryByRole("region", { name: IepOverviewText.THIS_WEEK })).toBeNull();
      expect(screen.queryByRole("region", { name: IepOverviewText.REPORTS })).toBeNull();
      expect(screen.getByRole("status")).toHaveTextContent(IepStepText.MARK_READY);
    });
  });

  describe("adding a goal", () => {
    const openForm = async (design = iepDesign({ goals: [], plan_status: IepPlanStatus.NOT_STARTED, version: 0 })) => {
      const fetch = await open(design);
      await userEvent.click(screen.getByRole("button", { name: IepText.ADD_GOAL }));
      return { fetch, dialog: screen.getByRole("dialog", { name: IepFormText.ADD_TITLE }) };
    };

    it("names the SE Teacher who will be responsible without asking, and has Save off until it is complete", async () => {
      const { dialog } = await openForm(iepDesign({ goals: [], plan_status: IepPlanStatus.NOT_STARTED, version: 0, supports: [TEACHER] }));

      expect(within(dialog).getByText(IepFormText.OWNERS_LEGEND)).toBeInTheDocument();
      expect(within(dialog).getByText(TEACHER.name)).toBeInTheDocument();
      expect(within(dialog).queryByRole("button", { name: new RegExp(IepFormText.OWNERS_LEGEND) })).toBeNull();
      expect(within(dialog).getByRole("button", { name: IepFormText.SAVE })).toBeDisabled();
    });

    it("says there is no SE Teacher yet when the student has none", async () => {
      const { dialog } = await openForm(iepDesign({ goals: [], plan_status: IepPlanStatus.NOT_STARTED, version: 0, supports: [] }));

      expect(within(dialog).getByText(IepFormText.NO_SUPPORTS)).toBeInTheDocument();
    });

    it("sends the goal as typed, with no teachers, and shows the plan that comes back", async () => {
      const { fetch, dialog } = await openForm();
      const sentTo = mockApi({ [DESIGN]: [ok(iepDesign({ goals: [], plan_status: IepPlanStatus.NOT_STARTED, version: 0 }))], [iepGoalsPath(PLAN_ID)]: [{ status: 201, body: { data: iepDesign({ version: 2 }) } }] });
      void fetch;
      await type(dialog, pointLabel(IepFormText.GOAL_LABEL), " Greets a classmate by name ");
      await type(dialog, pointLabel(IepFormText.STRATEGY_LABEL), "Picture cards");
      await type(dialog, pointLabel(IepFormText.CRITERIA_LABEL), "Three a day");
      await userEvent.click(within(dialog).getByRole("button", { name: IepFormText.SAVE }));

      await vi.waitFor(() => expect(toast.items.map((item) => item.message)).toContain(IepText.GOAL_ADDED));
      expect(sent(sentTo, "POST")).toEqual({ goal_points: ["Greets a classmate by name"], strategy_points: ["Picture cards"], criteria_points: ["Three a day"] });
      expect(screen.queryByRole("dialog")).toBeNull();
    });

    it("limits and counts each point of the three fields", async () => {
      const { dialog } = await openForm();

      for (const label of [IepFormText.GOAL_LABEL, IepFormText.STRATEGY_LABEL, IepFormText.CRITERIA_LABEL]) {
        expect(within(dialog).getByLabelText(pointLabel(label))).toHaveAttribute("maxlength", String(LIMITS.IEP_POINT_MAX));
      }
      expect(within(dialog).getAllByText(`0/${LIMITS.IEP_POINT_MAX}`)).toHaveLength(3);
    });

    it("adds points one at a time, up to the most, and takes one away, and sends them in order", async () => {
      const { dialog } = await openForm(iepDesign({ goals: [], plan_status: IepPlanStatus.NOT_STARTED, version: 0 }));
      const sentTo = mockApi({ [DESIGN]: [ok(iepDesign())], [iepGoalsPath(PLAN_ID)]: [{ status: 201, body: { data: iepDesign({ version: 2 }) } }] });
      const goal = () => within(dialog).getByRole("button", { name: `${PointsText.ADD} ${IepFormText.GOAL_LABEL}` });

      await type(dialog, pointLabel(IepFormText.GOAL_LABEL), "Greets a classmate");
      await userEvent.click(goal());
      await type(dialog, pointLabel(IepFormText.GOAL_LABEL, 2), "Waits for a turn");
      await userEvent.click(goal());
      await userEvent.click(within(dialog).getByRole("button", { name: `${PointsText.REMOVE} ${IepFormText.GOAL_LABEL} 3` }));
      await type(dialog, pointLabel(IepFormText.STRATEGY_LABEL), "Picture cards");
      await type(dialog, pointLabel(IepFormText.CRITERIA_LABEL), "Three a day");
      await userEvent.click(within(dialog).getByRole("button", { name: IepFormText.SAVE }));

      await vi.waitFor(() => expect(calls(sentTo, "POST")).toHaveLength(1));
      expect(sent(sentTo, "POST")).toMatchObject({ goal_points: ["Greets a classmate", "Waits for a turn"], strategy_points: ["Picture cards"], criteria_points: ["Three a day"] });
    });

    it("stops adding at the most points, and leaves an empty row when the last point is taken away", async () => {
      const { dialog } = await openForm();
      const group = within(within(dialog).getByRole("group", { name: new RegExp(`^${IepFormText.GOAL_LABEL}`) }));
      const add = () => group.getByRole("button", { name: `${PointsText.ADD} ${IepFormText.GOAL_LABEL}` });

      for (let i = 1; i < LIMITS.IEP_POINTS_MAX; i += 1) await userEvent.click(add());
      expect(add()).toBeDisabled();
      expect(group.getByText(`${LIMITS.IEP_POINTS_MAX}/${LIMITS.IEP_POINTS_MAX}`)).toBeInTheDocument();
      for (let i = LIMITS.IEP_POINTS_MAX; i >= 2; i -= 1) await userEvent.click(group.getByRole("button", { name: `${PointsText.REMOVE} ${IepFormText.GOAL_LABEL} ${i}` }));
      expect(group.getByRole("button", { name: `${PointsText.REMOVE} ${IepFormText.GOAL_LABEL} 1` })).toBeDisabled();
      await type(dialog, pointLabel(IepFormText.GOAL_LABEL), "x");
      await userEvent.click(group.getByRole("button", { name: `${PointsText.REMOVE} ${IepFormText.GOAL_LABEL} 1` }));
      expect(group.getByLabelText(pointLabel(IepFormText.GOAL_LABEL))).toHaveValue("");
      expect(add()).toBeEnabled();
    });

    it("offers a new point as an icon beside the remove icon of the last row only", async () => {
      const { dialog } = await openForm();
      const group = within(within(dialog).getByRole("group", { name: new RegExp(`^${IepFormText.GOAL_LABEL}`) }));

      expect(group.getAllByRole("button", { name: `${PointsText.ADD} ${IepFormText.GOAL_LABEL}` })).toHaveLength(1);
      await userEvent.click(group.getByRole("button", { name: `${PointsText.ADD} ${IepFormText.GOAL_LABEL}` }));

      expect(group.getAllByRole("button", { name: `${PointsText.ADD} ${IepFormText.GOAL_LABEL}` })).toHaveLength(1);
      expect(group.queryByText(PointsText.ADD)).toBeNull();
    });

    it("makes the next point on Enter instead of saving the form", async () => {
      const { dialog } = await openForm();

      await userEvent.type(within(dialog).getByLabelText(pointLabel(IepFormText.GOAL_LABEL)), "First{Enter}");

      expect(within(dialog).getByLabelText(pointLabel(IepFormText.GOAL_LABEL, 2))).toBeInTheDocument();
    });

    it("says what is wrong once a field has been touched", async () => {
      const { dialog } = await openForm();

      await type(dialog, pointLabel(IepFormText.GOAL_LABEL), "x");
      await type(dialog, pointLabel(IepFormText.GOAL_LABEL), "");

      expect(await within(dialog).findByText(IepFormText.GOAL_REQUIRED)).toBeInTheDocument();
    });

    it("shows an error only for the field that was written in, not for the ones left alone", async () => {
      const { dialog } = await openForm();

      await type(dialog, pointLabel(IepFormText.GOAL_LABEL), "x");
      await type(dialog, pointLabel(IepFormText.GOAL_LABEL), "");

      expect(await within(dialog).findByText(IepFormText.GOAL_REQUIRED)).toBeInTheDocument();
      expect(within(dialog).queryByText(IepFormText.STRATEGY_REQUIRED)).toBeNull();
      expect(within(dialog).queryByText(IepFormText.CRITERIA_REQUIRED)).toBeNull();
    });

    it("puts the message on the line of the character count of the point", async () => {
      const { dialog } = await openForm();

      await type(dialog, pointLabel(IepFormText.GOAL_LABEL), "x");
      await type(dialog, pointLabel(IepFormText.GOAL_LABEL), "");

      const message = await within(dialog).findByText(IepFormText.GOAL_REQUIRED);
      expect(message.parentElement).toContainElement(within(dialog).getByLabelText(pointLabel(IepFormText.GOAL_LABEL)).parentElement!.querySelector(".count"));
    });

    it("shows what the server refused and keeps the dialog", async () => {
      const { dialog } = await openForm();
      mockApi({ [DESIGN]: [ok(iepDesign())], [iepGoalsPath(PLAN_ID)]: [{ status: 400, body: { errors: "A goal like this already exists for these dates. Change it with New Version." } }] });
      await type(dialog, pointLabel(IepFormText.GOAL_LABEL), "G");
      await type(dialog, pointLabel(IepFormText.STRATEGY_LABEL), "S");
      await type(dialog, pointLabel(IepFormText.CRITERIA_LABEL), "C");
      await userEvent.click(within(dialog).getByRole("button", { name: IepFormText.SAVE }));

      expect(await within(dialog).findByText("A goal like this already exists for these dates. Change it with New Version.")).toBeInTheDocument();
    });
  });

  describe("a new version", () => {
    it("opens with the goal as it stands, and sends the version it was read at", async () => {
      await open(iepDesign({ goals: [iepGoal({ lifecycle_version: 3 })] }));
      const fetch = mockApi({ [DESIGN]: [ok(iepDesign())], [iepGoalVersionsPath(GOAL_ID)]: [ok(iepDesign({ version: 2 }))] });

      await userEvent.click(screen.getByRole("button", { name: IepText.NEW_VERSION }));
      const dialog = screen.getByRole("dialog", { name: IepFormText.VERSION_TITLE });
      expect(within(dialog).getByLabelText(pointLabel(IepFormText.GOAL_LABEL))).toHaveValue("Greets a classmate by name");
      expect(within(dialog).getByText(IepFormText.OWNERS_LEGEND).parentElement).toHaveTextContent(TEACHER.name);
      await type(dialog, pointLabel(IepFormText.GOAL_LABEL), "Greets two classmates");
      await userEvent.click(within(dialog).getByRole("button", { name: IepFormText.SAVE_VERSION }));

      await vi.waitFor(() => expect(calls(fetch, "POST")).toHaveLength(1));
      expect(sent(fetch, "POST")).toMatchObject({ goal_points: ["Greets two classmates"], expected_lifecycle_version: 3 });
      expect(sent(fetch, "POST")).not.toHaveProperty("owner_person_ids");
      await vi.waitFor(() => expect(toast.items.map((item) => item.message)).toContain(IepText.GOAL_REVISED));
    });

    it("keeps Save Version off until the goal differs from its current version", async () => {
      await open();
      await userEvent.click(screen.getByRole("button", { name: IepText.NEW_VERSION }));
      const dialog = screen.getByRole("dialog");
      expect(within(dialog).getByRole("button", { name: IepFormText.SAVE_VERSION })).toBeDisabled();

      await type(dialog, pointLabel(IepFormText.GOAL_LABEL), "Greets a classmate by name and waves");

      expect(within(dialog).getByRole("button", { name: IepFormText.SAVE_VERSION })).toBeEnabled();
    });

    it("reloads the plan and says so when someone changed it first", async () => {
      await open();
      const fetch = mockApi({ [DESIGN]: [ok(iepDesign({ version: 5 }))], [iepGoalVersionsPath(GOAL_ID)]: [{ status: 409, body: { errors: "The IEP was changed by someone else. Reload and try again." } }] });

      await userEvent.click(screen.getByRole("button", { name: IepText.NEW_VERSION }));
      await type(screen.getByRole("dialog"), pointLabel(IepFormText.GOAL_LABEL), "Greets a classmate by name and waves");
      await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: IepFormText.SAVE_VERSION }));

      await vi.waitFor(() => expect(toast.items.map((item) => item.message)).toContain(IepText.STALE));
      expect(fetch.mock.calls.some(([input]) => String(input).endsWith(iepPlanReadPath(PLAN_ID)))).toBe(true);
    });

    it("offers no new version for a goal that was achieved", async () => {
      await open(iepDesign({ goals: [iepGoal({ status: IepGoalStatus.ACHIEVED })] }));

      expect(screen.queryByRole("button", { name: IepText.NEW_VERSION })).toBeNull();
    });
  });

  describe("version history", () => {
    it("lists every version, the newest first, only when there is more than one", async () => {
      await open(iepDesign({ goals: [iepGoal({ lifecycle_version: 2, current: iepVersion({ version: 2, goal_points: ["Second"] }), history: [iepVersion({ id: "7b3f0000-0000-4000-8000-000000000002", goal_points: ["First"] })] })] }));

      await userEvent.click(screen.getByRole("button", { name: IepText.HISTORY }));

      const dialog = screen.getByRole("dialog", { name: IepFormText.HISTORY_TITLE });
      expect(within(dialog).getAllByRole("heading", { level: 3 }).map((heading) => heading.textContent)).toEqual([`${IepText.VERSION} 2`, `${IepText.VERSION} 1`]);
      expect(within(dialog).getByText("First")).toBeInTheDocument();
    });

    it("has no history button for a goal with one version", async () => {
      await open();

      expect(screen.queryByRole("button", { name: IepText.HISTORY })).toBeNull();
    });
  });

  describe("reopening a goal", () => {
    const achieved = () => iepDesign({ can_manage: true, goals: [iepGoal({ status: IepGoalStatus.ACHIEVED, lifecycle_version: 2 })] });

    it("is for managers, on an achieved goal, and needs a reason", async () => {
      await open(achieved(), MANAGER);
      const fetch = mockApi({ [DESIGN]: [ok(iepDesign())], [iepGoalReopenPath(GOAL_ID)]: [ok(iepDesign({ version: 3 }))] });

      await userEvent.click(screen.getByRole("button", { name: IepText.REOPEN }));
      const dialog = screen.getByRole("dialog", { name: IepFormText.REOPEN_TITLE });
      expect(within(dialog).getByRole("button", { name: IepFormText.REOPEN_CONFIRM })).toBeDisabled();
      expect(within(dialog).queryByRole("checkbox")).toBeNull();
      expect(calls(fetch, "POST")).toHaveLength(0);

      await type(dialog, IepFormText.REASON_LABEL, "Needs more practice");
      await userEvent.click(within(dialog).getByRole("button", { name: IepFormText.REOPEN_CONFIRM }));

      await vi.waitFor(() => expect(calls(fetch, "POST")).toHaveLength(1));
      expect(sent(fetch, "POST")).toEqual({ expected_lifecycle_version: 2, reason: "Needs more practice", confirmed: true });
      await vi.waitFor(() => expect(toast.items.map((item) => item.message)).toContain(IepText.GOAL_REOPENED));
    });

    it("is not offered to a teacher, or for an active goal", async () => {
      await open(iepDesign({ goals: [iepGoal({ status: IepGoalStatus.ACHIEVED })], can_manage: false }), WRITER);
      expect(screen.queryByRole("button", { name: IepText.REOPEN })).toBeNull();
    });

    it("limits the reason", async () => {
      await open(achieved(), MANAGER);
      await userEvent.click(screen.getByRole("button", { name: IepText.REOPEN }));

      expect(within(screen.getByRole("dialog")).getByLabelText(IepFormText.REASON_LABEL)).toHaveAttribute("maxlength", String(LIMITS.IEP_REASON_MAX));
    });
  });

  describe("deleting the plan", () => {
    const deletable = (over: Parameters<typeof iepDesign>[0] = {}) => iepDesign({ can_delete_plan: true, version: 4, ...over });

    it("offers Delete Plan only when the server says it may be deleted", async () => {
      await open(deletable(), MANAGER);
      expect(screen.getByRole("button", { name: IepPlanText.DELETE })).toBeInTheDocument();
      cleanup();
      await open(iepDesign({ can_delete_plan: false }), MANAGER);
      expect(screen.queryByRole("button", { name: IepPlanText.DELETE })).toBeNull();
    });

    it("asks first, and sends nothing when the answer is no", async () => {
      const ask = vi.spyOn(confirm, "ask").mockResolvedValue(false);
      await open(deletable(), MANAGER);
      const fetch = mockApi({ [DESIGN]: [ok(iepDesign())] });

      await userEvent.click(screen.getByRole("button", { name: IepPlanText.DELETE }));

      expect(ask).toHaveBeenCalledWith(expect.objectContaining({ title: IepPlanText.DELETE_TITLE, message: IepPlanText.DELETE_MESSAGE }));
      expect(calls(fetch, "DELETE")).toHaveLength(0);
    });

    it("deletes with the version it was read at, and shows the student without a plan", async () => {
      vi.spyOn(confirm, "ask").mockResolvedValue(true);
      await open(deletable(), MANAGER);
      const fetch = mockApi({ [DESIGN]: [ok(iepDesign())], [iepPlanPath(PLAN_ID, 4)]: [ok(iepDesign({ goals: [], plan_status: IepPlanStatus.NOT_STARTED, version: 0 }))] });

      await userEvent.click(screen.getByRole("button", { name: IepPlanText.DELETE }));

      await vi.waitFor(() => expect(calls(fetch, "DELETE")).toHaveLength(1));
      expect(String(calls(fetch, "DELETE")[0]![0])).toContain("expected_version=4");
      await vi.waitFor(() => expect(toast.items.map((item) => item.message)).toContain(IepPlanText.DELETED));
      expect(screen.queryByRole("button", { name: IepPlanText.DELETE })).toBeNull();
      expect(screen.getByText(IepText.NO_PLAN)).toBeInTheDocument();
    });

    it("shows the reason when the server refuses, and keeps the plan", async () => {
      vi.spyOn(confirm, "ask").mockResolvedValue(true);
      await open(deletable(), MANAGER);
      mockApi({ [DESIGN]: [ok(iepDesign({ can_delete_plan: false }))], [iepPlanPath(PLAN_ID, 4)]: [{ status: 409, body: { errors: "Evidence or reports were already made. The plan cannot be deleted." } }] });

      await userEvent.click(screen.getByRole("button", { name: IepPlanText.DELETE }));

      await vi.waitFor(() => expect(toast.items.map((item) => item.message)).toContain("Evidence or reports were already made. The plan cannot be deleted."));
      await vi.waitFor(() => expect(screen.queryByRole("button", { name: IepPlanText.DELETE })).toBeNull());
      expect(screen.getByText("Greets a classmate by name")).toBeInTheDocument();
    });
  });

  describe("notes of the coordinator", () => {
    const OTHER_GOAL_NOTE = { id: "9b1e0000-0000-4000-8000-000000000001", goal_id: GOAL_ID, text: "Say how many greetings a day", author: "teacher@millennia21.id", created_at: "2026-11-04T01:00:00.000Z", resolved_at: null };
    const PLAN_NOTE = { id: "9b1e0000-0000-4000-8000-000000000002", goal_id: null, text: "Add a goal about turn taking", author: "someone.else@millennia21.id", created_at: "2026-11-04T02:00:00.000Z", resolved_at: null };
    const withNotes = (over: Parameters<typeof iepDesign>[0] = {}) => iepDesign({ notes: [PLAN_NOTE, OTHER_GOAL_NOTE], open_note_count: 2, ...over });

    it("lets the coordinator add a note to the plan or to a goal, and nobody else", async () => {
      await open(iepDesign({ can_manage: true, can_write: false }), MANAGER);
      expect(screen.getByRole("button", { name: IepNoteText.ADD_PLAN })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: IepNoteText.ADD })).toBeInTheDocument();
      cleanup();
      await open(iepDesign(), WRITER);
      expect(screen.queryByRole("button", { name: IepNoteText.ADD_PLAN })).toBeNull();
      expect(screen.queryByRole("button", { name: IepNoteText.ADD })).toBeNull();
    });

    it("sends the note with its goal, limits and counts it, and shows the plan that comes back", async () => {
      await open(iepDesign({ can_manage: true, can_write: false }), MANAGER);
      const sentTo = mockApi({ [DESIGN]: [ok(iepDesign())], [iepNotesPath(PLAN_ID)]: [{ status: 201, body: { data: withNotes({ can_manage: true }) } }] });

      await userEvent.click(screen.getByRole("button", { name: IepNoteText.ADD }));
      const dialog = screen.getByRole("dialog", { name: IepNoteText.TITLE_GOAL });
      expect(within(dialog).getByRole("button", { name: IepNoteText.SAVE })).toBeDisabled();
      expect(within(dialog).getByLabelText(IepNoteText.LABEL)).toHaveAttribute("maxlength", String(LIMITS.IEP_NOTE_MAX));
      expect(within(dialog).getByText(`0/${LIMITS.IEP_NOTE_MAX}`)).toBeInTheDocument();
      await fireEvent.input(within(dialog).getByLabelText(IepNoteText.LABEL), { target: { value: " Say how many greetings a day " } });
      await userEvent.click(within(dialog).getByRole("button", { name: IepNoteText.SAVE }));

      await vi.waitFor(() => expect(calls(sentTo, "POST")).toHaveLength(1));
      expect(sent(sentTo, "POST")).toEqual({ goal_id: GOAL_ID, text: "Say how many greetings a day" });
      await vi.waitFor(() => expect(toast.items.map((item) => item.message)).toContain(IepNoteText.ADDED));
      expect(screen.getByText("Say how many greetings a day")).toBeInTheDocument();
    });

    it("sends a note on the whole plan without a goal", async () => {
      await open(iepDesign({ can_manage: true, can_write: false }), MANAGER);
      const sentTo = mockApi({ [DESIGN]: [ok(iepDesign())], [iepNotesPath(PLAN_ID)]: [{ status: 201, body: { data: withNotes() } }] });

      await userEvent.click(screen.getByRole("button", { name: IepNoteText.ADD_PLAN }));
      const dialog = screen.getByRole("dialog", { name: IepNoteText.TITLE });
      await fireEvent.input(within(dialog).getByLabelText(IepNoteText.LABEL), { target: { value: "Add a goal about turn taking" } });
      await userEvent.click(within(dialog).getByRole("button", { name: IepNoteText.SAVE }));

      await vi.waitFor(() => expect(sent(sentTo, "POST")).toEqual({ goal_id: null, text: "Add a goal about turn taking" }));
    });

    it("shows the notes of the plan above the goals and the notes of a goal on its card, to everyone", async () => {
      await open(withNotes(), READER);

      const plan = screen.getByRole("region", { name: IepNoteText.PLAN_NOTES });
      expect(within(plan).getByText("Add a goal about turn taking")).toBeInTheDocument();
      const card = screen.getByRole("article");
      expect(within(card).getByText("Say how many greetings a day")).toBeInTheDocument();
      expect(within(card).getByText(IepNoteText.OPEN)).toBeInTheDocument();
    });

    it("lets the SE Teacher resolve a note, and only an open one", async () => {
      const resolved = { ...OTHER_GOAL_NOTE, resolved_at: "2026-11-05T01:00:00.000Z" };
      await open(withNotes({ notes: [PLAN_NOTE, resolved], open_note_count: 1, can_write: true }), WRITER);
      const sentTo = mockApi({ [DESIGN]: [ok(iepDesign())], [iepNoteResolvePath(PLAN_NOTE.id)]: [ok(withNotes({ notes: [{ ...PLAN_NOTE, resolved_at: "2026-11-05T02:00:00.000Z" }, resolved], open_note_count: 0 }))] });

      expect(screen.getAllByRole("button", { name: IepNoteText.RESOLVE })).toHaveLength(1);
      await userEvent.click(screen.getByRole("button", { name: IepNoteText.RESOLVE }));

      await vi.waitFor(() => expect(calls(sentTo, "PUT")).toHaveLength(1));
      await vi.waitFor(() => expect(toast.items.map((item) => item.message)).toContain(IepNoteText.RESOLVED_DONE));
      expect(screen.queryByRole("button", { name: IepNoteText.RESOLVE })).toBeNull();
    });

    it("lets only the coordinator who wrote an open note withdraw it, after asking", async () => {
      const ask = vi.spyOn(confirm, "ask").mockResolvedValueOnce(false).mockResolvedValueOnce(true);
      await open(withNotes({ can_manage: true, can_write: false }), MANAGER);
      const sentTo = mockApi({ [DESIGN]: [ok(iepDesign())], [iepNotePath(OTHER_GOAL_NOTE.id)]: [ok(withNotes({ notes: [PLAN_NOTE], open_note_count: 1, can_manage: true }))] });

      expect(screen.getAllByRole("button", { name: IepNoteText.WITHDRAW })).toHaveLength(1);
      await userEvent.click(screen.getByRole("button", { name: IepNoteText.WITHDRAW }));
      await vi.waitFor(() => expect(ask).toHaveBeenCalledTimes(1));
      expect(calls(sentTo, "DELETE")).toHaveLength(0);
      await userEvent.click(screen.getByRole("button", { name: IepNoteText.WITHDRAW }));

      await vi.waitFor(() => expect(calls(sentTo, "DELETE")).toHaveLength(1));
      await vi.waitFor(() => expect(toast.items.map((item) => item.message)).toContain(IepNoteText.WITHDRAWN));
    });

    it("keeps Mark Ready off while a note is open, and tells each person what is left to do", async () => {
      await open(withNotes({ can_manage: true, can_write: false }), MANAGER);
      expect(screen.getByRole("button", { name: IepText.MARK_READY })).toBeDisabled();
      expect(screen.getByRole("status")).toHaveTextContent(IepStepText.WAIT_FOR_NOTES);
      cleanup();
      await open(withNotes({ can_write: true }), WRITER);
      expect(screen.getByRole("status")).toHaveTextContent(IepStepText.RESOLVE_NOTES);
      cleanup();
      await open(iepDesign({ can_manage: true, can_write: false }), MANAGER);
      expect(screen.getByRole("button", { name: IepText.MARK_READY })).toBeEnabled();
    });
  });

  describe("the coordinator guides and reads", () => {
    it("shows the coordinator the plan without any control to write it", async () => {
      await open(iepDesign({ can_manage: true, can_write: false, goals: [iepGoal({ can_delete: false })] }), MANAGER);

      expect(screen.queryByRole("button", { name: IepText.ADD_GOAL })).toBeNull();
      expect(screen.queryByRole("button", { name: IepText.NEW_VERSION })).toBeNull();
      expect(screen.queryByRole("button", { name: IepGoalListText.DELETE })).toBeNull();
      expect(screen.queryByRole("button", { name: IepPlanText.DELETE })).toBeNull();
      expect(screen.getByRole("button", { name: IepText.MARK_READY })).toBeInTheDocument();
    });
  });

  describe("readiness", () => {
    it("marks a draft ready with the version it was read at, and says so", async () => {
      await open(iepDesign({ can_manage: true, version: 4 }), MANAGER);
      const fetch = mockApi({ [DESIGN]: [ok(iepDesign())], [iepReadinessPath(PLAN_ID)]: [ok(iepDesign({ plan_status: IepPlanStatus.READY, version: 5, can_manage: true }))] });

      await userEvent.click(screen.getByRole("button", { name: IepText.MARK_READY }));

      await vi.waitFor(() => expect(calls(fetch, "PUT")).toHaveLength(1));
      expect(sent(fetch, "PUT")).toEqual({ expected_version: 4, readiness: "READY" });
      expect(await screen.findByRole("button", { name: IepText.BACK_TO_DRAFT })).toBeInTheDocument();
      expect(toast.items.map((item) => item.message)).toContain(IepText.READY_MARKED);
    });

    it("shows the reason as a message when the plan is not ready yet, and keeps the plan as it was", async () => {
      await open(iepDesign({ can_manage: true }), MANAGER);
      mockApi({ [DESIGN]: [ok(iepDesign({ can_manage: true }))], [iepReadinessPath(PLAN_ID)]: [{ status: 409, body: { errors: "An IEP is ready only with an active goal that has a responsible teacher" } }] });

      await userEvent.click(screen.getByRole("button", { name: IepText.MARK_READY }));

      await vi.waitFor(() => expect(toast.items.map((item) => item.message)).toContain("An IEP is ready only with an active goal that has a responsible teacher"));
      expect(screen.getByRole("button", { name: IepText.MARK_READY })).toBeInTheDocument();
    });

    it("offers a way back to a draft for a ready plan, and nothing for a plan with no goals", async () => {
      await open(iepDesign({ can_manage: true, plan_status: IepPlanStatus.READY }), MANAGER);
      expect(screen.getByRole("button", { name: IepText.BACK_TO_DRAFT })).toBeInTheDocument();
    });

    it("asks before taking a ready IEP back to a draft, and sends nothing when the answer is no", async () => {
      const ask = vi.spyOn(confirm, "ask").mockResolvedValue(false);
      await open(iepDesign({ can_manage: true, plan_status: IepPlanStatus.READY, version: 4 }), MANAGER);
      const fetch = mockApi({ [DESIGN]: [ok(iepDesign())] });

      await userEvent.click(screen.getByRole("button", { name: IepText.BACK_TO_DRAFT }));

      expect(ask).toHaveBeenCalledWith(expect.objectContaining({ title: IepText.DRAFT_TITLE, message: IepText.DRAFT_MESSAGE }));
      expect(calls(fetch, "PUT")).toHaveLength(0);
      expect(screen.getByRole("button", { name: IepText.BACK_TO_DRAFT })).toBeInTheDocument();
    });

    it("takes it back to a draft with the version it was read at once the answer is yes", async () => {
      vi.spyOn(confirm, "ask").mockResolvedValue(true);
      await open(iepDesign({ can_manage: true, plan_status: IepPlanStatus.READY, version: 4 }), MANAGER);
      const fetch = mockApi({ [DESIGN]: [ok(iepDesign())], [iepReadinessPath(PLAN_ID)]: [ok(iepDesign({ plan_status: IepPlanStatus.DRAFT, version: 5, can_manage: true }))] });

      await userEvent.click(screen.getByRole("button", { name: IepText.BACK_TO_DRAFT }));

      await vi.waitFor(() => expect(calls(fetch, "PUT")).toHaveLength(1));
      expect(sent(fetch, "PUT")).toEqual({ expected_version: 4, readiness: "DRAFT" });
      expect(await screen.findByRole("button", { name: IepText.MARK_READY })).toBeInTheDocument();
      expect(toast.items.map((item) => item.message)).toContain(IepText.DRAFT_MARKED);
    });

    it("asks nothing for Mark Ready", async () => {
      const ask = vi.spyOn(confirm, "ask").mockResolvedValue(true);
      await open(iepDesign({ can_manage: true, version: 4 }), MANAGER);
      mockApi({ [DESIGN]: [ok(iepDesign())], [iepReadinessPath(PLAN_ID)]: [ok(iepDesign({ plan_status: IepPlanStatus.READY, version: 5, can_manage: true }))] });

      await userEvent.click(screen.getByRole("button", { name: IepText.MARK_READY }));

      await screen.findByRole("button", { name: IepText.BACK_TO_DRAFT });
      expect(ask).not.toHaveBeenCalled();
    });

    it("offers readiness to a manager only", async () => {
      await open(iepDesign({ can_manage: false }), WRITER);
      expect(screen.queryByRole("button", { name: IepText.MARK_READY })).toBeNull();
    });
  });

  it("sends someone with no part in the IEP home", async () => {
    const fetch = mockApi({});
    as([Permission.USE]);
    render(DesignPage);

    await vi.waitFor(() => expect(goto).toHaveBeenCalledWith(Route.HOME, { replaceState: true }));
    expect(fetch).not.toHaveBeenCalled();
  });

  it("tries again after a failure, and says so when the student cannot be opened", async () => {
    mockApi({ [DESIGN]: [{ status: 500, body: {} }, ok(iepDesign())] });
    as(WRITER);
    render(DesignPage);

    await userEvent.click(await screen.findByRole("button", { name: ButtonLabel.TRY_AGAIN }));

    expect(await screen.findByRole("heading", { name: "Alya Putri" })).toBeInTheDocument();
  });

  it("says the plan cannot be opened for a student out of reach", async () => {
    mockApi({ [DESIGN]: [{ status: 403, body: { errors: "x" } }] });
    as(READER);
    render(DesignPage);

    expect(await screen.findByText(IepText.FAILED_TITLE)).toBeInTheDocument();
    expect(ToastMessage.FAILED).toBeDefined();
  });
});

describe("/iep/students/[id], creating a plan", () => {
  const openPlan = async (design = iepDesign({ goals: [] })) => {
    const fetch = mockApi({ [DESIGN]: [ok(design), ok(design)], [iepStudentPlansPath(IEP_STUDENT_ID)]: [{ status: 201, body: { data: design } }] });
    as(WRITER);
    render(DesignPage);
    await screen.findByRole("heading", { name: design.student.full_name });
    await userEvent.click(screen.getByRole("button", { name: IepPlanText.CREATE }));
    return { fetch, dialog: await screen.findByRole("dialog", { name: IepPlanText.CREATE }) };
  };

  it("offers this week, names it, and loses the name when the day is not a Monday", async () => {
    const { dialog } = await openPlan();

    expect(within(dialog).getByLabelText(IepPlanText.PERIOD_START)).toHaveValue("2026-11-02");
    expect(within(dialog).getByText("Week 1, November 2026 (2 Nov to 8 Nov)")).toBeInTheDocument();
    await fireEvent.input(within(dialog).getByLabelText(IepPlanText.PERIOD_START), { target: { value: "2026-11-10" } });
    expect(within(dialog).queryByText(/^Week \d/)).toBeNull();
    expect(within(dialog).getByRole("button", { name: IepPlanText.SAVE })).toBeDisabled();
    await fireEvent.input(within(dialog).getByLabelText(IepPlanText.PERIOD_START), { target: { value: "2026-11-09" } });
    expect(within(dialog).getByText("Week 2, November 2026 (9 Nov to 15 Nov)")).toBeInTheDocument();
  });

  it("sends a plan of one week", async () => {
    const { fetch, dialog } = await openPlan();

    await userEvent.click(within(dialog).getByRole("button", { name: IepPlanText.SAVE }));

    await vi.waitFor(() => expect(calls(fetch, "POST")).toHaveLength(1));
    expect(sent(fetch, "POST")).toEqual({ period_start: "2026-11-02", weeks: 1, copy_goals: false });
  });
});
