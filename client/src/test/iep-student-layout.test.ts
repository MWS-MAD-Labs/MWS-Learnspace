import { cleanup, render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { createRawSnippet, tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { iepEvidenceWeeksPath, iepPlanReadPath, iepProgressPath, iepStudentPath, iepStudentPlansPath, iepStudentReportsPath, iepWeeksPath } from "#lib/constants/api.ts";
import { ButtonLabel, IepJourneyText, IepPeriodPickerText, IepPlanText, IepTabLabel, IepText } from "#lib/constants/copy.ts";
import { IepPlanStatus } from "#lib/constants/iep.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { iepPlanIepRoute, iepProgramRoute, iepStudentReportsRoute, iepStudentRoute, Route, IEP_STUDENTS_TAB, iepMonthlyRoute, iepWeeklyRoute } from "#lib/constants/routes.ts";
import { addDays } from "#lib/utils/school-date.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";
import { IEP_STUDENT_ID, PLAN_ID, iepDesign, iepPlanInfo, iepProgress } from "./iep-fixtures.ts";

const { goto, navigated, pageState } = vi.hoisted(() => ({ goto: vi.fn(), navigated: { callback: null as null | ((nav: { from: { url: URL } | null }) => void) }, pageState: { params: {} as Record<string, string>, url: new URL("http://app.test/iep") } }));
vi.mock("$app/navigation", () => ({ goto, afterNavigate: (callback: (nav: { from: { url: URL } | null }) => void) => (navigated.callback = callback) }));
vi.mock("$app/state", () => ({ page: pageState }));

const { default: Layout } = await import("../routes/(app)/iep/students/[id]/+layout.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");
const { IepDesignState } = await import("#lib/stores/iep-design.svelte.ts");

const DESIGN = iepStudentPath(IEP_STUDENT_ID);
const PLANS = iepStudentPlansPath(IEP_STUDENT_ID);
const children = createRawSnippet(() => ({ render: () => "<p>Tab content</p>" }));
const tabs = () => screen.queryByRole("navigation", { name: IepTabLabel.NAVIGATION });

// The weeks are behind the name of the week looked at, the months in a choice beside it.
const openList = () => userEvent.click(screen.getByRole("button", { name: new RegExp(IepPeriodPickerText.CHOOSE) }));
const pickWeek = async (name: RegExp) => {
  await openList();
  await userEvent.click(await screen.findByRole("menuitem", { name }));
};
const pickMonth = async (name: string) => {
  await userEvent.click(screen.getByRole("button", { name: new RegExp(`^${IepPlanText.MONTH}`) }));
  await userEvent.click(await screen.findByRole("option", { name }));
};

const open = async (status: IepPlanStatus, path = iepWeeklyRoute(IEP_STUDENT_ID)) => {
  pageState.params = { id: IEP_STUDENT_ID };
  pageState.url = new URL(`http://app.test${path}`);
  mockApi({ [DESIGN]: [ok(iepDesign({ plan_status: status }))], [PLANS]: [ok({ items: [] })] });
  session.user = validMe({ permissions: [Permission.USE, Permission.IEP_READ] });
  render(Layout, { children });
  await screen.findByRole("heading", { name: "Alya Putri" });
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-05T03:00:00Z"));
});

afterEach(() => {
  session.user = null;
  goto.mockClear();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the layout of a student", () => {
  it("shows the student once for every page: the name, the class, the state of the IEP, and the way back", async () => {
    await open(IepPlanStatus.READY);

    expect(screen.getByText("Grade 1 Alpha")).toBeInTheDocument();
    expect(screen.getByText("Ready")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: IepText.BACK })).toHaveAttribute("href", IEP_STUDENTS_TAB);
    expect(screen.getByText("Tab content")).toBeInTheDocument();
  });

  it("has the tabs of the student under its name, with the Plan IEP first and no other plan", async () => {
    await open(IepPlanStatus.READY);
    const sub = within(screen.getByRole("navigation", { name: "Student IEP sections" }));
    expect(sub.getAllByRole("link")[0]).toHaveAttribute("href", iepPlanIepRoute(IEP_STUDENT_ID));
    expect(sub.queryByRole("link", { name: "Plan" })).toBeNull();
  });

  describe("the way back", () => {
    const cameFrom = async (from: string | null) => {
      navigated.callback?.({ from: from ? { url: new URL(`http://app.test${from}`) } : null });
      await tick();
    };
    const back = () => screen.getByRole("link", { name: IepText.BACK });
    const REPORT = `${iepStudentRoute(IEP_STUDENT_ID)}/reports/3ad65174-c810-451f-ac0a-bf98fe937d92`;

    it("goes to the list of students when the page was opened by its address", async () => {
      await open(IepPlanStatus.READY, REPORT);
      await cameFrom(null);
      expect(back()).toHaveAttribute("href", IEP_STUDENTS_TAB);
    });

    it("goes one step back, with the filters, when the page before was of the same student", async () => {
      await open(IepPlanStatus.READY, REPORT);
      await cameFrom(`${iepStudentReportsRoute(IEP_STUDENT_ID)}?report_type=PLAN`);
      expect(back()).toHaveAttribute("href", `${iepStudentReportsRoute(IEP_STUDENT_ID)}?report_type=PLAN`);
    });

    it("goes to the list of students when the page before was the list or another student", async () => {
      await open(IepPlanStatus.READY, REPORT);
      await cameFrom(Route.IEP);
      expect(back()).toHaveAttribute("href", IEP_STUDENTS_TAB);
      await cameFrom(`${iepStudentRoute("5d2c0000-0000-4000-8000-000000000002")}/plan`);
      expect(back()).toHaveAttribute("href", IEP_STUDENTS_TAB);
    });
  });

  it.each([IepPlanStatus.DRAFT, IepPlanStatus.NOT_STARTED, IepPlanStatus.READY])("shows one header and one row of tabs, the ones of the student, for a plan that is %s", async (status) => {
    await open(status);

    expect(screen.getAllByRole("heading", { level: 1 }).map((heading) => heading.textContent)).toEqual(["Alya Putri"]);
    expect(screen.getAllByRole("navigation")).toHaveLength(1);
    expect(within(tabs()!).getAllByRole("link").at(-1)).toHaveTextContent(IepTabLabel.PROGRESS);
  });

  it.each([
    [iepStudentRoute(IEP_STUDENT_ID), IepTabLabel.PROGRESS],
    [iepWeeklyRoute(IEP_STUDENT_ID), IepTabLabel.WEEKLY],
    [iepWeeklyRoute(IEP_STUDENT_ID), IepTabLabel.WEEKLY],
    [iepMonthlyRoute(IEP_STUDENT_ID), IepTabLabel.MONTHLY],
    [`${iepMonthlyRoute(IEP_STUDENT_ID)}/2026-11`, IepTabLabel.MONTHLY],
    [iepProgramRoute(IEP_STUDENT_ID), IepTabLabel.PROGRAM],
    [iepPlanIepRoute(IEP_STUDENT_ID), IepTabLabel.PLAN_IEP],
  ])("keeps the tab the page is under lit for %s", async (path, label) => {
    await open(IepPlanStatus.READY, path);

    const current = within(tabs()!).getAllByRole("link").filter((link) => link.getAttribute("aria-current") === "page");
    expect(current.map((link) => link.textContent)).toEqual([label]);
  });

  it("tells what the page waits for while the plan is not ready, with where the plan stands and the way to it, instead of its content", async () => {
    await open(IepPlanStatus.DRAFT, iepMonthlyRoute(IEP_STUDENT_ID));

    expect(await screen.findByText("Monthly Is Not Open Yet")).toBeInTheDocument();
    expect(screen.getByText("How This IEP Goes")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: IepJourneyText.OPEN_PLAN })).toHaveAttribute("href", iepPlanIepRoute(IEP_STUDENT_ID));
    expect(screen.queryByText("Tab content")).toBeNull();
    expect(goto).not.toHaveBeenCalled();
  });

  it("says which semester a week waits for when only that one is not approved, with the tabs open", async () => {
    const plan_iep_semesters = [
      { name: "Semester 1", start_date: "2026-07-01", end_date: "2026-10-31", approved: true },
      { name: "Semester 2", start_date: "2026-11-01", end_date: "2027-06-30", approved: false },
    ];
    pageState.params = { id: IEP_STUDENT_ID };
    pageState.url = new URL(`http://app.test${iepWeeklyRoute(IEP_STUDENT_ID)}`);
    mockApi({ [DESIGN]: [ok(iepDesign({ plan_status: IepPlanStatus.READY, plan_iep_approved: false, plan_iep_semesters }))], [PLANS]: [ok({ items: [] })] });
    session.user = validMe({ permissions: [Permission.USE, Permission.IEP_READ, Permission.IEP_WRITE] });
    render(Layout, { children });

    expect(await screen.findByText("Weekly Is Not Open Yet")).toBeInTheDocument();
    expect(screen.getByText(/The Plan IEP of Semester 2 is not approved yet/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: IepJourneyText.OPEN_PLAN })).toHaveAttribute("href", iepPlanIepRoute(IEP_STUDENT_ID));
    expect(screen.queryByText("Tab content")).toBeNull();
    expect(within(tabs()!).getByRole("link", { name: IepTabLabel.MONTHLY })).toHaveAttribute("href", iepMonthlyRoute(IEP_STUDENT_ID));
    expect(goto).not.toHaveBeenCalled();
  });

  it("names the weeks, not the months, on the page of the weeks and of the evidence", async () => {
    await open(IepPlanStatus.DRAFT, iepWeeklyRoute(IEP_STUDENT_ID));

    expect(await screen.findByText("Weekly Is Not Open Yet")).toBeInTheDocument();
  });

  it("says the IEP cannot be opened for a student out of reach, and shows no tab content", async () => {
    pageState.params = { id: IEP_STUDENT_ID };
    pageState.url = new URL(`http://app.test${iepWeeklyRoute(IEP_STUDENT_ID)}`);
    mockApi({ [DESIGN]: [{ status: 403, body: { errors: "x" } }], [PLANS]: [{ status: 403, body: { errors: "x" } }] });
    session.user = validMe({ permissions: [Permission.USE, Permission.IEP_READ] });
    render(Layout, { children });

    expect(await screen.findByText(IepText.FAILED_TITLE)).toBeInTheDocument();
    expect(screen.queryByText("Tab content")).toBeNull();
  });

  it("tries again after a failure", async () => {
    pageState.params = { id: IEP_STUDENT_ID };
    pageState.url = new URL(`http://app.test${iepWeeklyRoute(IEP_STUDENT_ID)}`);
    mockApi({ [DESIGN]: [{ status: 500, body: {} }, ok(iepDesign())], [PLANS]: [ok({ items: [] })] });
    session.user = validMe({ permissions: [Permission.USE, Permission.IEP_READ] });
    render(Layout, { children });

    await userEvent.click(await screen.findByRole("button", { name: ButtonLabel.TRY_AGAIN }));

    expect(await screen.findByRole("heading", { name: "Alya Putri" })).toBeInTheDocument();
  });

  it("sends someone with no part in the IEP home, and asks the server for nothing", async () => {
    pageState.params = { id: IEP_STUDENT_ID };
    const fetch = mockApi({});
    session.user = validMe({ permissions: [Permission.USE] });
    render(Layout, { children });

    await vi.waitFor(() => expect(goto).toHaveBeenCalledWith(Route.HOME, { replace: true }));
    expect(fetch).not.toHaveBeenCalled();
  });

  it("names the week in the header and moves between the weeks by month and the short weeks of the month", async () => {
    const OLDER = "4e7a0000-0000-4000-8000-000000000002";
    // The server says the month and the number of each week.
    const NUMBER: Record<string, number> = { "2026-11-02": 1, "2026-11-09": 2, "2026-10-26": 4, "2026-10-19": 3, "2026-10-12": 2, "2026-10-05": 1 };
    const plan = (id: string, period_start: string, plan_status: IepPlanStatus) => ({ id, period_start, period_end: addDays(period_start, 6), weeks: 1, copied_from_id: null, month: period_start === "2026-10-26" ? "2026-10" : period_start.slice(0, 7), week_number: NUMBER[period_start]!, days: 7, closing: [], plan_status, goal_count: 1, evidence_state: "NOT_STARTED", report: null, units: [{ week_starting: period_start, week_number: NUMBER[period_start]!, evidence_state: "NOT_STARTED", report: null }] });
    // Newest first, as the server lists them: November has two weeks and October four.
    const items = [
      plan("4e7a0000-0000-4000-8000-000000000009", "2026-11-09", IepPlanStatus.DRAFT),
      plan(PLAN_ID, "2026-11-02", IepPlanStatus.DRAFT),
      plan(OLDER, "2026-10-26", IepPlanStatus.CLOSED),
      plan("4e7a0000-0000-4000-8000-000000000110", "2026-10-19", IepPlanStatus.CLOSED),
      plan("4e7a0000-0000-4000-8000-000000000120", "2026-10-12", IepPlanStatus.CLOSED),
      plan("4e7a0000-0000-4000-8000-000000000130", "2026-10-05", IepPlanStatus.CLOSED),
    ];
    const older = iepDesign({ plan: iepPlanInfo({ id: OLDER, period_start: "2026-10-26", period_end: "2026-11-01", month: "2026-10", week_number: 4 }), plan_status: IepPlanStatus.CLOSED });
    pageState.params = { id: IEP_STUDENT_ID };
    pageState.url = new URL(`http://app.test${iepWeeklyRoute(IEP_STUDENT_ID)}`);
    mockApi({ [DESIGN]: [ok(iepDesign({ plan_status: IepPlanStatus.READY })), ok(iepDesign({ plan_status: IepPlanStatus.READY }))], [iepPlanReadPath(OLDER)]: [ok(older)], [PLANS]: Array(4).fill(ok({ items })) });
    session.user = validMe({ permissions: [Permission.USE, Permission.IEP_READ] });
    render(Layout, { children });
    await screen.findByRole("heading", { name: "Alya Putri" });

    expect(screen.getByTitle("2 Nov to 8 Nov")).toHaveTextContent("November 2026");
    const picker = within(screen.getByRole("group", { name: IepPlanText.SWITCH }));
    expect(picker.getByText("Plan Draft")).toBeInTheDocument();
    expect(picker.queryByRole("button", { name: IepPlanText.THIS_WEEK })).toBeNull();
    await openList();
    const listed = screen.getAllByRole("menuitem");
    expect(listed.map((item) => item.getAttribute("aria-label"))).toEqual(["Week 1, November 2026 | 2 – 8. Plan Draft", "Week 2, November 2026 | 9 – 15. Plan Draft"]);
    expect(listed[0]).toHaveAttribute("aria-current", "true");
    expect(listed[0]).toHaveTextContent("W1, 2-8 Nov");
    await userEvent.keyboard("{Escape}");

    // The arrow goes on into the month before.
    await userEvent.click(picker.getByRole("button", { name: IepPeriodPickerText.PREVIOUS_WEEK }));
    expect(await screen.findByTitle("26 Oct to 1 Nov")).toBeInTheDocument();
    await openList();
    expect(screen.getAllByRole("menuitem", { name: /^Week \d, October 2026 .*Plan Closed/ })).toHaveLength(4);
    await userEvent.keyboard("{Escape}");
    await userEvent.click(await screen.findByRole("button", { name: IepPlanText.THIS_WEEK }));
    expect(await screen.findByTitle("2 Nov to 8 Nov")).toBeInTheDocument();
  });
});

describe("the week in the address of a student", () => {
  const OLDER = "4e7a0000-0000-4000-8000-000000000002";
  const plan = (id: string, period_start: string, week_number: number, month: string) => ({ id, period_start, period_end: addDays(period_start, 6), weeks: 1, copied_from_id: null, month, week_number, days: 7, closing: [], plan_status: IepPlanStatus.DRAFT, goal_count: 1, evidence_state: "NOT_STARTED", report: null, units: [{ week_starting: period_start, week_number: week_number, evidence_state: "NOT_STARTED", report: null }] });
  const items = [plan(PLAN_ID, "2026-11-02", 1, "2026-11"), plan(OLDER, "2026-10-26", 4, "2026-10")];
  const older = () => iepDesign({ plan_status: IepPlanStatus.READY, plan: iepPlanInfo({ id: OLDER, period_start: "2026-10-26", period_end: "2026-11-01", month: "2026-10", week_number: 4 }) });

  it("opens the week the address names, and keeps it in the links of the tabs", async () => {
    pageState.params = { id: IEP_STUDENT_ID };
    pageState.url = new URL(`http://app.test${iepWeeklyRoute(IEP_STUDENT_ID)}?week=2026-10-26`);
    const fetch = mockApi({ [DESIGN]: [ok(iepDesign({ plan_status: IepPlanStatus.READY }))], [iepPlanReadPath(OLDER)]: [ok(older())], [PLANS]: Array(3).fill(ok({ items })) });
    session.user = validMe({ permissions: [Permission.USE, Permission.IEP_READ] });
    render(Layout, { children });
    await screen.findByRole("heading", { name: "Alya Putri" });

    expect(await screen.findByTitle("26 Oct to 1 Nov")).toHaveTextContent("October 2026");
    expect(fetch.mock.calls.some(([url]) => String(url).endsWith(DESIGN))).toBe(false);
    expect(within(tabs()!).getByRole("link", { name: IepTabLabel.WEEKLY })).toHaveAttribute("href", iepWeeklyRoute(IEP_STUDENT_ID));
  });

  it("puts the week picked in the address, and takes it out again for this week", async () => {
    pageState.params = { id: IEP_STUDENT_ID };
    pageState.url = new URL(`http://app.test${iepWeeklyRoute(IEP_STUDENT_ID)}`);
    goto.mockClear();
    mockApi({
      [DESIGN]: [ok(iepDesign({ plan_status: IepPlanStatus.READY })), ok(iepDesign({ plan_status: IepPlanStatus.READY }))],
      [iepPlanReadPath(OLDER)]: [ok(older())],
      [PLANS]: Array(4).fill(ok({ items })),
      [iepEvidenceWeeksPath(OLDER)]: [ok({ items: [] })],
      [iepEvidenceWeeksPath(PLAN_ID)]: [ok({ items: [] })],
      [iepStudentReportsPath(IEP_STUDENT_ID, { size: "20" })]: [ok({ items: [], paging: { page: 1, size: 20, total: 0, total_pages: 1 } })],
      [iepProgressPath(OLDER)]: [ok(iepProgress())],
      [iepProgressPath(PLAN_ID)]: [ok(iepProgress())],
    });
    session.user = validMe({ permissions: [Permission.USE, Permission.IEP_READ] });
    render(Layout, { children });
    await screen.findByRole("heading", { name: "Alya Putri" });

    await pickMonth("October 2026");
    await vi.waitFor(() => expect(goto).toHaveBeenCalledWith(`${pageState.url.pathname}?week=2026-10-26`, { replace: true }));
    await userEvent.click(await screen.findByRole("button", { name: IepPlanText.THIS_WEEK }));
    await vi.waitFor(() => expect(goto).toHaveBeenLastCalledWith(pageState.url.pathname, { replace: true }));
  });

  it("leaves a week the student has no plan in out of reach, and offers no month without a week to open", async () => {
    pageState.params = { id: IEP_STUDENT_ID };
    pageState.url = new URL(`http://app.test${iepWeeklyRoute(IEP_STUDENT_ID)}`);
    const calendar = [
      { id: "6a000000-0000-4000-8000-000000000001", month: "2026-09", week_number: 4, start_date: "2026-09-28", end_date: "2026-09-30", days: 3, closing: ["MONTH", "MID_SEMESTER"], semester_id: "5e3a0000-0000-4000-8000-000000000001", edited: false, locked: false, started: true },
      { id: "6a000000-0000-4000-8000-000000000002", month: "2026-11", week_number: 1, start_date: "2026-11-02", end_date: "2026-11-08", days: 7, closing: [], semester_id: "5e3a0000-0000-4000-8000-000000000001", edited: false, locked: false, started: true },
      { id: "6a000000-0000-4000-8000-000000000003", month: "2026-11", week_number: 2, start_date: "2026-11-09", end_date: "2026-11-15", days: 7, closing: [], semester_id: "5e3a0000-0000-4000-8000-000000000001", edited: false, locked: false, started: true },
    ];
    mockApi({ [DESIGN]: [ok(iepDesign({ plan_status: IepPlanStatus.READY }))], [PLANS]: Array(3).fill(ok({ items })), [iepWeeksPath()]: [ok({ items: calendar })] });
    session.user = validMe({ permissions: [Permission.USE, Permission.IEP_READ] });
    render(Layout, { children });
    await screen.findByRole("heading", { name: "Alya Putri" });

    // The calendar comes after the page; until then the picker holds the weeks of the plans.
    await vi.waitFor(() => expect(screen.getByRole("button", { name: IepPeriodPickerText.PREVIOUS_WEEK })).toBeDisabled());
    expect(screen.getByRole("button", { name: IepPeriodPickerText.NEXT_WEEK })).toBeDisabled();
    expect(screen.queryByRole("button", { name: new RegExp(`^${IepPlanText.MONTH}`) })).toBeNull();
    await openList();
    expect(screen.getByRole("menuitem", { name: /^Week 1, November 2026/ })).toBeEnabled();
    expect(screen.getByRole("menuitem", { name: /^Week 2, November 2026.*No plan$/ })).toBeDisabled();
  });
});

describe("the progress of a student", () => {
  const WEEKS = iepEvidenceWeeksPath(PLAN_ID);
  const weeks = (states: string[]) => ok({ items: states.map((state, index) => ({ week_starting: `2026-10-${String(5 + index * 7).padStart(2, "0")}`, state, version: 1, entry_count: 1, submitted_at: null })), no_school_weeks: [] });
  const REPORTS = iepStudentReportsPath(IEP_STUDENT_ID, { size: "20" });
  const PROGRESS = iepProgressPath(PLAN_ID);
  const reportsOf = (total: number) => ok({ items: [], paging: { page: 1, size: 1, total, total_pages: total } });
  const load = async (status: IepPlanStatus, weeksReply = weeks([]), total = 0) => {
    mockApi({ [DESIGN]: [ok(iepDesign({ plan_status: status }))], [PLANS]: [ok({ items: [] })], [WEEKS]: [weeksReply], [REPORTS]: [reportsOf(total)], [PROGRESS]: [ok(iepProgress())] });
    const state = new IepDesignState(IEP_STUDENT_ID, () => "2026-11-05");
    await state.load();
    return state;
  };

  it("counts only the weeks that were submitted", async () => {
    const state = await load(IepPlanStatus.READY, weeks(["SUBMITTED", "DRAFT", "SUBMITTED"]));

    expect(state.submittedWeeks).toBe(2);
    expect(state.noEvidenceYet).toBe(false);
  });

  it("knows a ready plan has no evidence yet, and does not guess when it cannot ask", async () => {
    expect((await load(IepPlanStatus.READY)).noEvidenceYet).toBe(true);
    const failed = await load(IepPlanStatus.READY, { status: 500, body: {} });
    expect(failed.submittedWeeks).toBeNull();
    expect(failed.noEvidenceYet).toBe(false);
  });

  it("does not ask about evidence for a plan that is not ready", async () => {
    const fetch = mockApi({ [DESIGN]: [ok(iepDesign({ plan_status: IepPlanStatus.DRAFT }))], [PLANS]: [ok({ items: [] })] });
    const state = new IepDesignState(IEP_STUDENT_ID, () => "2026-11-05");

    await state.load();

    expect(state.submittedWeeks).toBeNull();
    expect(fetch.mock.calls.some(([url]) => String(url).includes("/evidence"))).toBe(false);
  });

  it("counts the reports that were made, approved or not", async () => {
    expect((await load(IepPlanStatus.READY, weeks(["SUBMITTED"]), 3)).reportCount).toBe(3);
    expect((await load(IepPlanStatus.READY)).reportCount).toBe(0);
  });

  it("keeps the scores of each goal and the counts of the overview", async () => {
    const state = await load(IepPlanStatus.READY, weeks(["SUBMITTED"]));

    expect(state.progress?.goals.map((goal) => goal.goal_text)).toEqual(["Greets a classmate by name", "Asks for a break with a card"]);
    expect(state.progress?.summary).toMatchObject({ active_goals: 1, achieved_goals: 1 });
    expect(state.progressKnown).toBe(true);
  });

  it("shows no progress when it cannot be read, and still knows the rest", async () => {
    mockApi({ [DESIGN]: [ok(iepDesign({ plan_status: IepPlanStatus.READY }))], [PLANS]: [ok({ items: [] })], [WEEKS]: [weeks(["SUBMITTED"])], [REPORTS]: [reportsOf(1)], [PROGRESS]: [{ status: 500, body: {} }] });
    const state = new IepDesignState(IEP_STUDENT_ID, () => "2026-11-05");

    await state.load();

    expect(state.progress).toBeNull();
    expect(state.progressKnown).toBe(true);
    expect(state.submittedWeeks).toBe(1);
  });
});


describe("looking at another week of the student", () => {
  const OTHER = "6e3f0000-0000-4000-8000-000000000001";
  const LATER = "6e3f0000-0000-4000-8000-000000000002";
  const planDesign = (id: string, status = IepPlanStatus.READY) => iepDesign({ plan_status: status, plan: iepPlanInfo({ id, period_start: "2026-10-26", period_end: "2026-11-01", month: "2026-10", week_number: 4 }) });
  const weeksOf = (id: string) => iepEvidenceWeeksPath(id);
  const REPORTS = iepStudentReportsPath(IEP_STUDENT_ID, { size: "20" });
  const emptyWeeks = ok({ items: [], no_school_weeks: [] });
  const noReports = ok({ items: [], paging: { page: 1, size: 20, total: 0, total_pages: 1 } });

  // A fetch whose answer for some paths is held until `release` is called, to tell which answer came last.
  function held(delayed: string[]) {
    const queues = new Map<string, (() => void)[]>();
    const routes: Record<string, unknown> = {
      [DESIGN]: ok(planDesign(PLAN_ID)),
      [iepPlanReadPath(OTHER)]: ok(planDesign(OTHER)),
      [iepPlanReadPath(LATER)]: ok(planDesign(LATER)),
      [PLANS]: ok({ items: [] }),
      [weeksOf(PLAN_ID)]: emptyWeeks,
      [REPORTS]: noReports,
    };
    const calls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL) => {
        const url = String(input);
        calls.push(url);
        const key = Object.keys(routes).find((path) => url.endsWith(path));
        const reply = key ? (routes[key] as ReturnType<typeof ok>) : emptyWeeks;
        const answer = () => new Response(JSON.stringify(reply.body ?? {}), { status: reply.status });
        if (key && delayed.includes(key)) return new Promise<Response>((resolve) => queues.set(key, [...(queues.get(key) ?? []), () => resolve(answer())]));
        return Promise.resolve(answer());
      }),
    );
    return { calls, release: (path: string) => queues.get(path)?.forEach((resolve) => resolve()) };
  }

  const loaded = async () => {
    const state = new IepDesignState(IEP_STUDENT_ID, () => "2026-11-05");
    await state.load();
    return state;
  };

  it("keeps the week that was asked for last when the answers come in the wrong order", async () => {
    const api = held([iepPlanReadPath(OTHER)]);
    const state = await loaded();

    const slow = state.selectPlan(OTHER);
    await state.selectPlan(LATER);
    api.release(iepPlanReadPath(OTHER));
    await slow;

    expect(state.design?.plan?.id).toBe(LATER);
    expect(state.planId).toBe(LATER);
    expect(state.switching).toBe(false);
  });

  it("reads only the plan, the weeks of evidence and the progress of the week, not the plans, the calendar or the reports again", async () => {
    const api = held([]);
    const state = await loaded();
    const before = api.calls.length;

    await state.selectPlan(OTHER);

    const after = api.calls.slice(before);
    expect(after).toHaveLength(3);
    expect(after.some((url) => url.endsWith(PLANS) || url.endsWith(REPORTS))).toBe(false);
  });

  it("is not left switching when another tab asks for the plan to be read again in the middle of it", async () => {
    const api = held([iepPlanReadPath(OTHER)]);
    const state = await loaded();

    const reading = state.selectPlan(OTHER);
    state.markStale();
    const refreshing = state.refreshIfStale();
    api.release(iepPlanReadPath(OTHER));
    await Promise.all([reading, refreshing]);

    expect(state.switching).toBe(false);
    expect(state.design?.plan?.id).toBe(OTHER);
  });

  it("does not move to another week while the page with text not saved says no", async () => {
    const api = held([]);
    const state = await loaded();
    state.leaveGuard = async () => false;
    const before = api.calls.length;

    await state.selectPlan(OTHER);

    expect(state.design?.plan?.id).toBe(PLAN_ID);
    expect(api.calls.length).toBe(before);
  });

  it("says it is switching while the week is read, with the old week kept until the new one comes", async () => {
    const api = held([iepPlanReadPath(OTHER)]);
    const state = await loaded();

    const reading = state.selectPlan(OTHER);

    expect(state.switching).toBe(true);
    expect(state.design?.plan?.id).toBe(PLAN_ID);
    api.release(iepPlanReadPath(OTHER));
    await reading;
    expect(state.switching).toBe(false);
    expect(state.design?.plan?.id).toBe(OTHER);
  });
});

describe("the picker of weeks above a student", () => {
  const OLDER = "4e7a0000-0000-4000-8000-000000000002";
  const plan = (id: string, period_start: string, week_number: number) => ({ id, period_start, period_end: addDays(period_start, 6), weeks: 1, copied_from_id: null, month: "2026-11", week_number, days: 7, closing: [], plan_status: IepPlanStatus.DRAFT, goal_count: 1, evidence_state: "NOT_STARTED", report: null, units: [{ week_starting: period_start, week_number: week_number, evidence_state: "NOT_STARTED", report: null }] });
  const items = [plan(PLAN_ID, "2026-11-09", 2), plan(OLDER, "2026-11-02", 1)];

  const open = async (path = iepWeeklyRoute(IEP_STUDENT_ID), olderStatus = IepPlanStatus.DRAFT) => {
    pageState.params = { id: IEP_STUDENT_ID };
    pageState.url = new URL(`http://app.test${path}`);
    const older = iepDesign({ plan_status: olderStatus, plan: iepPlanInfo({ id: OLDER, period_start: "2026-11-02", period_end: "2026-11-08", month: "2026-11", week_number: 1 }) });
    mockApi({ [DESIGN]: [ok(iepDesign({ plan_status: IepPlanStatus.READY }))], [iepPlanReadPath(OLDER)]: [ok(older)], [PLANS]: Array(3).fill(ok({ items })), [iepEvidenceWeeksPath(OLDER)]: [ok({ items: [], no_school_weeks: [] })], [iepProgressPath(OLDER)]: [ok(iepProgress())], [iepEvidenceWeeksPath(PLAN_ID)]: [ok({ items: [], no_school_weeks: [] })], [iepProgressPath(PLAN_ID)]: [ok(iepProgress())], [iepStudentReportsPath(IEP_STUDENT_ID, { size: "20" })]: [ok({ items: [], paging: { page: 1, size: 20, total: 0, total_pages: 1 } })] });
    session.user = validMe({ permissions: [Permission.USE, Permission.IEP_READ] });
    render(Layout, { children });
    await screen.findByRole("heading", { name: "Alya Putri" });
    return within(screen.queryByRole("group", { name: IepPlanText.SWITCH }) ?? document.body);
  };

  it("shows no card beside the page: the week is above it, and another is chosen from its list", async () => {
    const picker = await open();

    expect(screen.queryByRole("complementary")).toBeNull();
    expect(picker.getByRole("button", { name: /^W2, 9-15 Nov/ })).toBeInTheDocument();
    await pickWeek(/^Week 1, November 2026/);
    await vi.waitFor(() => expect(goto).toHaveBeenCalled());
  });

  it("stays on the page when a week whose plan is not ready is chosen, since the page says what it waits for", async () => {
    await open(iepWeeklyRoute(IEP_STUDENT_ID));
    goto.mockClear();

    await pickWeek(/^Week 1, November 2026/);

    await vi.waitFor(() => expect(goto).toHaveBeenCalled());
    expect([...new Set(goto.mock.calls.map(([address]) => String(address).split("?")[0]))]).toEqual([iepWeeklyRoute(IEP_STUDENT_ID)]);
    expect(await screen.findByText("Weekly Is Not Open Yet")).toBeInTheDocument();
  });

  it("stays on the page when the week chosen has a plan that is ready", async () => {
    await open(iepWeeklyRoute(IEP_STUDENT_ID), IepPlanStatus.READY);
    goto.mockClear();

    await pickWeek(/^Week 1, November 2026/);

    await vi.waitFor(() => expect(goto).toHaveBeenCalled());
    expect(goto.mock.calls.map(([address]) => String(address).split("?")[0])).toEqual([iepWeeklyRoute(IEP_STUDENT_ID)]);
  });

  it("has no weeks above the IEP of the semester, which is not a week, and has them above the rest", async () => {
    await open(iepProgramRoute(IEP_STUDENT_ID));
    expect(screen.queryByRole("group", { name: IepPlanText.SWITCH })).toBeNull();
    cleanup();

    await open(iepWeeklyRoute(IEP_STUDENT_ID));
    expect(screen.getByRole("group", { name: IepPlanText.SWITCH })).toBeInTheDocument();
  });

});

describe("the weeks of one plan of a month", () => {
  const unit = (week_starting: string, week_number: number) => ({ week_starting, week_number, evidence_state: "NOT_STARTED", report: null });
  const month = {
    id: PLAN_ID, period_start: "2026-11-01", period_end: "2026-11-30", weeks: 4, copied_from_id: null, month: "2026-11", week_number: 1, days: 30, closing: ["MONTH"],
    plan_status: IepPlanStatus.READY, goal_count: 1, evidence_state: "NOT_STARTED", report: null,
    units: [unit("2026-11-01", 1), unit("2026-11-09", 2), unit("2026-11-16", 3), unit("2026-11-23", 4)],
  };
  const calendar = [["2026-11-01", "2026-11-08", 1], ["2026-11-09", "2026-11-15", 2], ["2026-11-16", "2026-11-22", 3], ["2026-11-23", "2026-11-30", 4]].map(([start_date, end_date, week_number], index) => ({
    id: `6a000000-0000-4000-8000-00000000010${index}`, month: "2026-11", week_number, start_date, end_date, days: 7, closing: [], semester_id: "5e3a0000-0000-4000-8000-000000000001", edited: false, locked: false, started: true,
  }));

  it("moves between the weeks without reading another plan, and keeps the week in the address", async () => {
    pageState.params = { id: IEP_STUDENT_ID };
    pageState.url = new URL(`http://app.test${iepWeeklyRoute(IEP_STUDENT_ID)}`);
    goto.mockClear();
    const fetch = mockApi({
      [DESIGN]: [ok(iepDesign({ plan_status: IepPlanStatus.READY, plan: iepPlanInfo({ ...month, units: undefined } as never) }))],
      [PLANS]: Array(3).fill(ok({ items: [month] })),
      [iepWeeksPath()]: [ok({ items: calendar })],
      [iepEvidenceWeeksPath(PLAN_ID)]: [ok({ items: [], no_school_weeks: [] })],
      [iepProgressPath(PLAN_ID)]: [ok(iepProgress())],
      [iepStudentReportsPath(IEP_STUDENT_ID, { size: "20" })]: [ok({ items: [], paging: { page: 1, size: 20, total: 0, total_pages: 1 } })],
    });
    session.user = validMe({ permissions: [Permission.USE, Permission.IEP_READ] });
    render(Layout, { children });
    await screen.findByRole("heading", { name: "Alya Putri" });
    const picker = within(await screen.findByRole("group", { name: IepPlanText.SWITCH }));
    const reads = () => fetch.mock.calls.filter(([url]) => String(url).includes("/plans/")).length;
    const before = reads();

    await vi.waitFor(() => expect(picker.getByRole("button", { name: IepPeriodPickerText.NEXT_WEEK })).toBeEnabled());
    await userEvent.click(picker.getByRole("button", { name: IepPeriodPickerText.NEXT_WEEK }));

    await vi.waitFor(() => expect(goto).toHaveBeenLastCalledWith(`${iepWeeklyRoute(IEP_STUDENT_ID)}?week=2026-11-09`, { replace: true }));
    expect(reads()).toBe(before);
    expect(picker.getByRole("button", { name: IepPlanText.THIS_WEEK })).toBeInTheDocument();
  });
});

describe("the months above the page of a month", () => {
  const OCT = "4e7a0000-0000-4000-8000-0000000000c1";
  const unit = (week_starting: string, week_number: number) => ({ week_starting, week_number, evidence_state: "NOT_STARTED", report: null });
  const plan = (id: string, month: string, start: string, end: string) => ({
    id, period_start: start, period_end: end, weeks: 1, copied_from_id: null, month, week_number: 1, days: 30, closing: ["MONTH"],
    plan_status: IepPlanStatus.READY, goal_count: 1, evidence_state: "NOT_STARTED", report: null, units: [unit(start, 1)],
  });
  const items = [plan(PLAN_ID, "2026-11", "2026-11-01", "2026-11-30"), plan(OCT, "2026-10", "2026-10-01", "2026-10-31")];
  const calendar = [["2026-10", "2026-10-01", "2026-10-31"], ["2026-11", "2026-11-01", "2026-11-30"]].map(([month, start_date, end_date], index) => ({
    id: `6a000000-0000-4000-8000-00000000020${index}`, month, week_number: 1, start_date, end_date, days: 30, closing: [], semester_id: "5e3a0000-0000-4000-8000-000000000001", edited: false, locked: false, started: true,
  }));
  const older = () => iepDesign({ plan_status: IepPlanStatus.READY, plan: iepPlanInfo({ id: OCT, period_start: "2026-10-01", period_end: "2026-10-31", month: "2026-10", weeks: 1 }) });

  it("lists the months instead of the weeks, marks the one looked at, and opens another month as the month document", async () => {
    pageState.params = { id: IEP_STUDENT_ID };
    pageState.url = new URL(`http://app.test${iepMonthlyRoute(IEP_STUDENT_ID)}`);
    goto.mockClear();
    mockApi({
      [DESIGN]: [ok(iepDesign({ plan_status: IepPlanStatus.READY, plan: iepPlanInfo({ ...items[0], units: undefined } as never) }))],
      [iepPlanReadPath(OCT)]: [ok(older())],
      [PLANS]: Array(3).fill(ok({ items })),
      [iepWeeksPath()]: [ok({ items: calendar })],
      [iepEvidenceWeeksPath(PLAN_ID)]: [ok({ items: [], no_school_weeks: [] })],
      [iepEvidenceWeeksPath(OCT)]: [ok({ items: [], no_school_weeks: [] })],
      [iepProgressPath(PLAN_ID)]: [ok(iepProgress())],
      [iepProgressPath(OCT)]: [ok(iepProgress())],
      [iepStudentReportsPath(IEP_STUDENT_ID, { size: "20" })]: [ok({ items: [], paging: { page: 1, size: 20, total: 0, total_pages: 1 } })],
    });
    session.user = validMe({ permissions: [Permission.USE, Permission.IEP_READ] });
    render(Layout, { children });
    await screen.findByRole("heading", { name: "Alya Putri" });
    const months = within(await screen.findByRole("group", { name: "Months" }));

    expect(screen.queryByRole("group", { name: IepPlanText.SWITCH })).toBeNull();
    expect(months.getByText("Not Started")).toBeInTheDocument();
    expect(months.getByRole("button", { name: IepPlanText.NEXT_MONTH })).toBeDisabled();
    await openList();
    expect(screen.getAllByRole("menuitem").map((item) => item.textContent?.trim())).toEqual(["October 2026Not Started", "November 2026Not Started"]);
    await userEvent.click(screen.getByRole("menuitem", { name: /^October/ }));

    await vi.waitFor(() => expect(goto).toHaveBeenCalledWith(expect.stringContaining(iepMonthlyRoute(IEP_STUDENT_ID)), { replace: true }));
    await vi.waitFor(() => expect(months.getByRole("button", { name: /^October 2026/ })).toBeInTheDocument());
  });
});

describe("where a student opens when the address names no week", () => {
  const JULY = "4e7a0000-0000-4000-8000-0000000000a1";
  const unit = (week: string, report: { id: string; status: string } | null) => ({ week_starting: week, week_number: 1, evidence_state: "SUBMITTED", report });
  const plan = (id: string, period_start: string, plan_status: IepPlanStatus, report: { id: string; status: string } | null) => ({ id, period_start, period_end: addDays(period_start, 6), weeks: 1, copied_from_id: null, month: period_start.slice(0, 7), week_number: 1, days: 7, closing: [], plan_status, goal_count: 1, evidence_state: "SUBMITTED", report, units: [unit(period_start, report)] });
  const items = [plan(PLAN_ID, "2026-11-02", IepPlanStatus.DRAFT, null), plan(JULY, "2026-07-01", IepPlanStatus.READY, { id: "c4d10000-0000-4000-8000-0000000000a1", status: "EDITOR_REVIEW" })];
  const julyDesign = iepDesign({ plan: iepPlanInfo({ id: JULY, period_start: "2026-07-01", period_end: "2026-07-07", month: "2026-07" }), plan_status: IepPlanStatus.READY });

  it("opens a reviewer on the week that has a report waiting, and a writer on today's week, whose plan is still a draft", async () => {
    pageState.params = { id: IEP_STUDENT_ID };
    pageState.url = new URL(`http://app.test${iepWeeklyRoute(IEP_STUDENT_ID)}`);
    mockApi({ [DESIGN]: [ok(iepDesign({ plan_status: IepPlanStatus.DRAFT }))], [iepPlanReadPath(JULY)]: [ok(julyDesign)], [PLANS]: Array(4).fill(ok({ items })) });
    session.user = validMe({ permissions: [Permission.USE, Permission.IEP_READ, Permission.IEP_MANAGE] });
    render(Layout, { children });

    expect(await screen.findByTitle("1 Jul to 7 Jul")).toBeInTheDocument();
    expect(screen.queryByText(/Is Not Open Yet/)).toBeNull();
    cleanup();

    mockApi({ [DESIGN]: [ok(iepDesign({ plan_status: IepPlanStatus.DRAFT }))], [PLANS]: Array(4).fill(ok({ items })) });
    session.user = validMe({ permissions: [Permission.USE, Permission.IEP_READ, Permission.IEP_WRITE] });
    render(Layout, { children });

    expect(await screen.findByText(/Is Not Open Yet/)).toBeInTheDocument();
    // The months whose plan is ready can be opened from the page that waits.
    const months = within(screen.getByRole("navigation", { name: "Months With a Ready Plan" }));
    expect(months.getByRole("link", { name: /^July 2026/ }).getAttribute("href")).toBe(`${iepWeeklyRoute(IEP_STUDENT_ID)}?week=2026-07-01`);
  });
});
