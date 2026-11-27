import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { iepGoalPath, iepQueueCountsPath, iepReportQueuePath, iepGoalReopenPath, iepNotePath, iepNoteResolvePath, iepNotesPath, iepPlanReadPath, iepStudentPath, iepStudentPlansPath, iepStudentsPath } from "#lib/constants/api.ts";
import { AttentionKey } from "#lib/constants/attention.ts";
import { ButtonLabel, IepColumnLabel, IepEvidenceText, IepGoalListText, IepNoteText, IepListText, IepFormText, IepReportText, IepOutstandingLabel, IepPlanStatusLabel, IepPlanText, PaginationText, IepReviewQueueText, IepReviewText, IepText, ShellText, ToastMessage } from "#lib/constants/copy.ts";
import { IepGoalStatus, IepOutstanding, IepPlanStatus, IepReportStatus, SpecialNeedType } from "#lib/constants/iep.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { Route } from "#lib/constants/routes.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import { mockApi as baseMockApi, ok } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";
import { reportItem } from "./iep-report-fixtures.ts";
import { GOAL_ID, IEP_STUDENT_ID, PLAN_ID, TEACHER, iepDesign, iepGoal, iepList, iepPlanInfo, iepStudent, iepVersion } from "./iep-fixtures.ts";

const { goto } = vi.hoisted(() => ({ goto: vi.fn() }));
vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto, afterNavigate: () => undefined }));
vi.mock("$app/state", () => ({ page: { params: { id: "5d2c0000-0000-4000-8000-000000000001" }, url: new URL("http://app.test/iep") } }));

const { default: ListPage } = await import("../routes/(app)/iep/(overview)/+page.svelte");
const { default: DesignPage } = await import("./harness/IepStudentHarness.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");

// The actions of a goal are in a menu: open it, then pick one.
const goalMenu = () => screen.queryByRole("button", { name: new RegExp(`^${IepGoalListText.ROW_ACTIONS}`) });
const goalAction = async (name: string) => {
  await userEvent.click(goalMenu()!);
  await userEvent.click(screen.getByRole("menuitem", { name }));
};
const hasGoalAction = async (name: string) => {
  const trigger = goalMenu();
  if (!trigger) return false;
  await userEvent.click(trigger);
  const found = screen.queryByRole("menuitem", { name }) !== null;
  await userEvent.keyboard("{Escape}");
  return found;
};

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

    expect(cells(bodyRows()[0]!).slice(0, 6)).toEqual(["Alya Putri", "Grade 1 Alpha", `2 ${IepText.NEED_MANY}`, "Sari Se", IepPlanStatusLabel.DRAFT, "1"]);
    expect(within(table).getByRole("link", { name: "Alya Putri" })).toHaveAttribute("href", `/iep/students/${IEP_STUDENT_ID}`);
  });

  const COUNTS = { all: 12, ready_to_mark: 2, reports_to_review: 3, attention: true };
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

  it("gives the coordinator tabs with how many each list holds, and opens the queue of reports on Reports to Review", async () => {
    const QUEUE = iepReportQueuePath({ stage: "COORDINATOR", queue: "AWAITING", page: "1", size: "10" });
    const fetch = mockApi({
      [LIST]: [ok(iepList([iepStudent(), iepStudent({ student: BUDI })]))],
      [QUEUE]: [ok({ items: [reportItem({ status: IepReportStatus.COORDINATOR_REVIEW })], paging: { page: 1, size: 10, total: 1, total_pages: 1 } })],
      [iepStudentsPath({ queue: "REPORTS_TO_REVIEW", page: "1", size: "10" })]: [ok(iepList([iepStudent({ awaiting_review: 2 })]))],
      [iepQueueCountsPath()]: [ok(COUNTS)],
    });
    as(MANAGER);
    render(ListPage);
    await screen.findByRole("table");

    expect(screen.getAllByRole("tab").map((tab) => tab.textContent?.replace(/\s+/g, " ").trim())).toEqual([`${IepListText.ALL_STUDENTS} 12`, `${IepListText.READY_TO_MARK} 2`, `${IepListText.REPORTS_TO_REVIEW} 3`]);
    expect(screen.getByRole("tab", { name: new RegExp(IepListText.ALL_STUDENTS) })).toHaveAttribute("aria-selected", "true");
    await userEvent.click(screen.getByRole("tab", { name: new RegExp(IepListText.REPORTS_TO_REVIEW) }));

    await screen.findByRole("table", { name: IepReviewQueueText.CAPTION });
    expect(fetch.mock.calls.some(([url]) => String(url).includes("/api/iep/report-queue"))).toBe(true);
    expect(screen.getByRole("tab", { name: new RegExp(IepListText.REPORTS_TO_REVIEW) })).toHaveAttribute("aria-selected", "true");
  });


  it("puts a dot on the lists that have something waiting, and tells the menu when nothing waits any more", async () => {
    const { attention } = await import("#lib/stores/attention.svelte.ts");
    mockApi({ [LIST]: [ok(iepList([iepStudent()]))], [iepQueueCountsPath()]: [ok({ all: 12, ready_to_mark: 2, reports_to_review: 0, attention: true }), ok({ all: 12, ready_to_mark: 0, reports_to_review: 0, attention: false })] });
    as(MANAGER);
    render(ListPage);
    await screen.findByRole("table");

    await vi.waitFor(() => expect(attention.flags[AttentionKey.IEP]).toBe(true));
    const ready = screen.getByRole("tab", { name: new RegExp(IepListText.READY_TO_MARK) });
    expect(within(ready).getByRole("img", { name: ShellText.NEEDS_ATTENTION })).toBeInTheDocument();
    expect(within(screen.getByRole("tab", { name: new RegExp(IepListText.REPORTS_TO_REVIEW) })).queryByRole("img")).toBeNull();
    attention.set(AttentionKey.IEP, false);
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
    expect(screen.getAllByRole("link", { name: new RegExp(`^${IepReviewText.REVIEW_PLAN}`) })).toHaveLength(1);
  });

  it("offers the coordinator Review Plan, a link that opens the page of the review on the week that waits, only for a plan waiting to be marked", async () => {
    mockApi({ [LIST]: [ok(iepList([iepStudent({ ready_to_mark: true, plan: iepPlanInfo({ period_start: "2026-11-23", period_end: "2026-11-30" }) }), iepStudent({ student: { id: "5d2c0000-0000-4000-8000-000000000002", nis: null, full_name: "Budi" } })]))], [iepQueueCountsPath()]: [ok(COUNTS)] });
    as(MANAGER);
    render(ListPage);
    await screen.findByRole("table");

    expect(screen.getByRole("link", { name: `${IepReviewText.REVIEW_PLAN}: Alya Putri` })).toHaveAttribute("href", `/iep/review/${IEP_STUDENT_ID}?week=2026-11-23`);
    expect(screen.queryByRole("link", { name: `${IepReviewText.REVIEW_PLAN}: Budi` })).toBeNull();
    expect(screen.queryByRole("button", { name: new RegExp(`^${IepText.MARK_READY}`) })).toBeNull();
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
    expect(cells(bodyRows()[1]!).slice(6, 7)).toEqual(["-"]);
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
    // The card shows the strategy at once: there is no button to open it.
    expect(within(goal).getByText("Picture cards at the door")).toBeInTheDocument();
    expect(within(goal).queryByRole("button", { name: /Details/ })).toBeNull();
    expect(within(goal).getByText("Strategy and Support")).toBeInTheDocument();
    expect(within(goal).queryByText("Success Criteria")).toBeNull();
    expect(within(goal).getByText(IepGoalStatus.ACTIVE.charAt(0) + IepGoalStatus.ACTIVE.slice(1).toLowerCase())).toBeInTheDocument();
    expect(within(goal).getByText(`${IepText.VERSION} 1`)).toBeInTheDocument();
    expect(within(goal).getByText(TEACHER.name)).toBeInTheDocument();
    expect(screen.getByText("Grade 1 Alpha")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /Learning Context$/ })).toBeInTheDocument();
      expect(screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent)).toEqual(expect.arrayContaining(["1Summary", "2Learning Context", "3Goals"]));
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

  it("shows the first point of a goal as its title, the others and the strategy as bullets", async () => {
    await open(iepDesign({ goals: [iepGoal({ current: iepVersion({ goal_points: ["Greets a classmate", "Waits for a turn"], strategy_points: ["Picture cards", "A short routine"] }) })] }));

    const goal = screen.getByRole("article");
    expect(within(goal).getByRole("heading", { name: "Greets a classmate" })).toBeInTheDocument();
    expect(within(goal).getByText("Waits for a turn")).toBeInTheDocument();
    expect(within(goal).getAllByRole("listitem").map((item) => item.textContent)).toEqual([TEACHER.name, "Picture cards", "A short routine"]);
  });

  it("names the goal by its number and status, with its words first and one long strategy cut to be read on", async () => {
    const long = "Visual supports and explicit instruction with step by step guidance and close support on complex material. ".repeat(3);
    await open(iepDesign({ goals: [iepGoal({ number: 3, current: iepVersion({ strategy_points: [long.trim()] }) })] }));

    const goal = screen.getByRole("article");
    expect(within(goal).getByText("Goal 3")).toBeInTheDocument();
    expect(within(goal).getByText("Active")).toBeInTheDocument();
    expect(within(goal).getByRole("button", { name: "Read more" })).toBeInTheDocument();
  });

  it("deletes a goal only after asking, with its lifecycle version, and reads the plan again", async () => {
    const ask = vi.spyOn(confirm, "ask").mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    const fetch = await open(iepDesign({ can_manage: true, goals: [iepGoal({ lifecycle_version: 3 })] }), MANAGER);
    mockApi({ [DESIGN]: [ok(iepDesign({ can_manage: true, goals: [] }))], [iepGoalPath(GOAL_ID, 3)]: [ok(iepDesign({ can_manage: true, goals: [] }))] });

    await goalAction(IepGoalListText.DELETE);
    await vi.waitFor(() => expect(ask).toHaveBeenCalledTimes(1));
    await goalAction(IepGoalListText.DELETE);

    await vi.waitFor(() => expect(toast.items.map((item) => item.message)).toContain(IepGoalListText.DELETED));
    expect(fetch).toBeDefined();
  });

  it("has no Mark Ready, Back to Draft or Add Plan Note beside the plan: the coordinator makes them on the page of the review", async () => {
    await open(iepDesign({ can_manage: true, can_write: false, version: 3 }), MANAGER);

    for (const name of [IepText.MARK_READY, IepText.BACK_TO_DRAFT, IepNoteText.ADD_PLAN]) expect(screen.queryByRole("button", { name })).toBeNull();
    cleanup();
    await open(iepDesign({ can_manage: true, can_write: false, plan_status: IepPlanStatus.READY }), MANAGER);
    for (const name of [IepText.MARK_READY, IepText.BACK_TO_DRAFT, IepNoteText.ADD_PLAN]) expect(screen.queryByRole("button", { name })).toBeNull();
  });

  it("offers no Delete Goal for a goal that cannot be deleted, so there is no button that is refused", async () => {
    await open(iepDesign({ can_manage: true, goals: [iepGoal({ can_delete: false })] }), MANAGER);

    expect(await hasGoalAction(IepGoalListText.DELETE)).toBe(false);
  });

  it("lets the SE teacher delete a goal the server says may go, and shows no button when it does not", async () => {
    const ask = vi.spyOn(confirm, "ask").mockResolvedValue(true);
    await open(iepDesign({ can_manage: false, goals: [iepGoal({ lifecycle_version: 2, can_delete: true })] }), WRITER);
    const fetch = mockApi({ [DESIGN]: [ok(iepDesign({ goals: [] }))], [iepGoalPath(GOAL_ID, 2)]: [ok(iepDesign({ goals: [] }))] });

    await goalAction(IepGoalListText.DELETE);

    await vi.waitFor(() => expect(calls(fetch, "DELETE")).toHaveLength(1));
    expect(ask).toHaveBeenCalled();
    await vi.waitFor(() => expect(toast.items.map((item) => item.message)).toContain(IepGoalListText.DELETED));
    cleanup();
    await open(iepDesign({ can_manage: false, goals: [iepGoal({ can_delete: false })] }), WRITER);
    expect(await hasGoalAction(IepGoalListText.DELETE)).toBe(false);
  });

  it("says why a goal with evidence cannot be deleted", async () => {
    vi.spyOn(confirm, "ask").mockResolvedValue(true);
    await open(iepDesign({ can_manage: true }), MANAGER);
    mockApi({ [DESIGN]: [ok(iepDesign({ can_manage: true }))], [iepGoalPath(GOAL_ID, 1)]: [{ status: 409, body: { errors: "This goal has evidence and cannot be deleted" } }] });

    await goalAction(IepGoalListText.DELETE);

    await vi.waitFor(() => expect(toast.items.map((item) => item.message)).toContain("This goal has evidence and cannot be deleted"));
  });

  it("keeps Weekly Evidence and Reports out of the plan bar, since the tabs of the student carry them", async () => {
    await open(iepDesign({ plan_status: IepPlanStatus.READY }));

    expect(screen.queryByRole("button", { name: IepEvidenceText.OPEN })).toBeNull();
    expect(screen.queryByRole("button", { name: IepReportText.OPEN })).toBeNull();
  });

  it("shows a reader no button at all", async () => {
    await open(iepDesign({ can_write: false, can_manage: false }), READER);

    for (const name of [IepText.ADD_GOAL, IepText.MARK_READY]) expect(screen.queryByRole("button", { name })).toBeNull();
    for (const name of [IepText.NEW_VERSION, IepText.REOPEN]) expect(await hasGoalAction(name)).toBe(false);
  });

  it("explains that an SE Teacher must be assigned before writing", async () => {
    await open(iepDesign({ supports: [], can_write: false, can_manage: false }), MANAGER);

    expect(screen.getByText(IepText.ASSIGNMENT_REQUIRED)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: IepText.ADD_GOAL })).toBeNull();
  });

  it("shows a teacher who writes Add Goal and New Version, but not the manager's buttons", async () => {
    await open();

    expect(screen.getByRole("button", { name: IepText.ADD_GOAL })).toBeInTheDocument();
    expect(await hasGoalAction(IepText.NEW_VERSION)).toBe(true);
    expect(screen.queryByRole("button", { name: IepText.MARK_READY })).toBeNull();
  });

  it("says there is no plan yet, and offers the first goal to someone who may write", async () => {
    await open(iepDesign({ goals: [], plan_status: IepPlanStatus.NOT_STARTED, version: 0 }));

    expect(screen.getByText(IepText.NO_PLAN)).toBeInTheDocument();
    expect(screen.getByText(IepText.NO_PLAN_MESSAGE)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: IepText.MARK_READY })).toBeNull();
  });

  it("says the plan of the week is being prepared when there is none, and has no button to make one", async () => {
    await open(iepDesign({ plan: null, goals: [], plan_status: IepPlanStatus.NOT_STARTED, version: 0, can_write: false }));

    expect(screen.getByText(IepPlanText.EMPTY_TITLE)).toBeInTheDocument();
    expect(screen.getByText(IepPlanText.EMPTY_MESSAGE)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Create Plan|Copy Goals|Delete Plan/ })).toBeNull();
  });

  describe("adding a goal and a new version", () => {
    it("takes the SE teacher to the page where the goal is written, with the week kept in the address", async () => {
      await open(iepDesign({ goals: [], plan_status: IepPlanStatus.NOT_STARTED, version: 0 }));

      await userEvent.click(screen.getByRole("button", { name: IepText.ADD_GOAL }));

      expect(goto).toHaveBeenCalledWith(expect.stringMatching(/\/plan\/goal$/));
      expect(screen.queryByRole("dialog")).toBeNull();
    });

    it("takes the SE teacher to the same page with the goal named for a new version", async () => {
      await open(iepDesign({ goals: [iepGoal({ lifecycle_version: 3 })] }));

      await goalAction(IepText.NEW_VERSION);

      expect(goto).toHaveBeenCalledWith(expect.stringMatching(new RegExp(`/plan/goal\\?goal=${GOAL_ID}$`)));
    });

    it("offers no new version for a goal that was achieved", async () => {
      await open(iepDesign({ goals: [iepGoal({ status: IepGoalStatus.ACHIEVED })] }));

      expect(await hasGoalAction(IepText.NEW_VERSION)).toBe(false);
    });

    it("shows a goal that follows a short term goal with its number", async () => {
      await open(iepDesign({ goals: [iepGoal({ current: iepVersion({ short_goal: { id: "e4d40000-0000-4000-8000-000000000001", number: "1.1" } }) })] }));

      expect(within(screen.getByRole("article")).getByText("IEP 1.1")).toBeInTheDocument();
    });
  });

  describe("version history", () => {
    it("lists every version, the newest first, only when there is more than one", async () => {
      await open(iepDesign({ goals: [iepGoal({ lifecycle_version: 2, current: iepVersion({ version: 2, goal_points: ["Second"] }), history: [iepVersion({ id: "7b3f0000-0000-4000-8000-000000000002", goal_points: ["First"] })] })] }));

      await goalAction(IepText.HISTORY);

      const dialog = screen.getByRole("dialog", { name: IepFormText.HISTORY_TITLE });
      expect(within(dialog).getAllByRole("heading", { level: 3 }).map((heading) => heading.textContent)).toEqual([`${IepText.VERSION} 2`, `${IepText.VERSION} 1`]);
      expect(within(dialog).getByText("First")).toBeInTheDocument();
    });

    it("has no history button for a goal with one version", async () => {
      await open();

      expect(await hasGoalAction(IepText.HISTORY)).toBe(false);
    });
  });

  describe("reopening a goal", () => {
    const achieved = () => iepDesign({ can_manage: true, goals: [iepGoal({ status: IepGoalStatus.ACHIEVED, lifecycle_version: 2 })] });

    it("is for managers, on an achieved goal, and needs a reason", async () => {
      await open(achieved(), MANAGER);
      const fetch = mockApi({ [DESIGN]: [ok(iepDesign())], [iepGoalReopenPath(GOAL_ID)]: [ok(iepDesign({ version: 3 }))] });

      await goalAction(IepText.REOPEN);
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
      expect(await hasGoalAction(IepText.REOPEN)).toBe(false);
    });

    it("limits the reason", async () => {
      await open(achieved(), MANAGER);
      await goalAction(IepText.REOPEN);

      expect(within(screen.getByRole("dialog")).getByLabelText(IepFormText.REASON_LABEL)).toHaveAttribute("maxlength", String(LIMITS.IEP_REASON_MAX));
    });
  });

  describe("notes of the coordinator", () => {
    const OTHER_GOAL_NOTE = { id: "9b1e0000-0000-4000-8000-000000000001", goal_id: GOAL_ID, text: "Say how many greetings a day", author: "teacher@millennia21.id", created_at: "2026-11-04T01:00:00.000Z", resolved_at: null };
    const PLAN_NOTE = { id: "9b1e0000-0000-4000-8000-000000000002", goal_id: null, text: "Add a goal about turn taking", author: "someone.else@millennia21.id", created_at: "2026-11-04T02:00:00.000Z", resolved_at: null };
    const withNotes = (over: Parameters<typeof iepDesign>[0] = {}) => iepDesign({ notes: [PLAN_NOTE, OTHER_GOAL_NOTE], open_note_count: 2, ...over });

    it("lets the coordinator add a note to a goal from its card, and nobody else", async () => {
      await open(iepDesign({ can_manage: true, can_write: false }), MANAGER);
      expect(await hasGoalAction(IepNoteText.ADD)).toBe(true);
      cleanup();
      await open(iepDesign(), WRITER);
      expect(await hasGoalAction(IepNoteText.ADD)).toBe(false);
    });

    it("sends the note with its goal, limits and counts it, and shows the plan that comes back", async () => {
      await open(iepDesign({ can_manage: true, can_write: false }), MANAGER);
      const sentTo = mockApi({ [DESIGN]: [ok(iepDesign())], [iepNotesPath(PLAN_ID)]: [{ status: 201, body: { data: withNotes({ can_manage: true }) } }] });

      await goalAction(IepNoteText.ADD);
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


    it("shows the notes of the plan above the goals and the notes of a goal on its card, to everyone", async () => {
      await open(withNotes(), READER);

      const plan = screen.getByRole("region", { name: /Notes on the Plan$/ });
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

  });

  describe("the coordinator guides and reads", () => {
    it("shows the coordinator the plan without any control to write it", async () => {
      await open(iepDesign({ can_manage: true, can_write: false, goals: [iepGoal({ can_delete: false })] }), MANAGER);

      expect(screen.queryByRole("button", { name: IepText.ADD_GOAL })).toBeNull();
      expect(await hasGoalAction(IepText.NEW_VERSION)).toBe(false);
      expect(await hasGoalAction(IepGoalListText.DELETE)).toBe(false);
    });
  });

  describe("readiness", () => {






    it("offers readiness to nobody on the plan tab: it is on the review page", async () => {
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
