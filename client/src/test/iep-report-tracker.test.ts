import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { createRawSnippet } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import { classReportsWaitingPath, iepReportTrackerPath, iepReportWaitingPath } from "#lib/constants/api.ts";
import { AttentionKey } from "#lib/constants/attention.ts";
import { NarrativeStatus, ReviewBlock, ReviewKind } from "#lib/constants/class-narrative.ts";
import { ReportTrackerText, TrackerDecision, WaitingAct, WaitingReportsText, WaitingRole } from "#lib/constants/class-report.ts";
import { ClassTableText, ClassText, NavLabel } from "#lib/constants/copy.ts";
import { IepDeliveryState } from "#lib/constants/iep.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { Route } from "#lib/constants/routes.ts";
import { attention } from "#lib/stores/attention.svelte.ts";
import { iepRowHref, iepSetupGaps, iepTrackerColumns, partsOf, statesNotOf } from "#lib/utils/iep-report-tracker.ts";
import { visibleNavSections } from "#lib/utils/navigation.ts";
import { reportParts, reportsRedirect, visibleReportTabs } from "#lib/utils/report-tabs.ts";
import { draftValue, sentValue, trackerState, trackerStatusOptions, type TrackerCell } from "#lib/utils/report-tracker.ts";
import { waitingIepRow } from "#lib/utils/waiting-reports.ts";
import type { IepReportTracker, IepReportTrackerItem, IepTrackerKind, WaitingIepReport } from "#lib/validation/iep-report-tracker.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";

const { goto } = vi.hoisted(() => ({ goto: vi.fn() }));
vi.mock("$app/navigation", () => ({ goto }));
const pageState = vi.hoisted(() => ({ url: new URL("http://app.test/reports/iep") }));
vi.mock("$app/state", () => ({ page: pageState }));

const { default: IepReportsPage } = await import("../routes/(app)/reports/(tabs)/iep/+page.svelte");
const { default: ReportsLayout } = await import("../routes/(app)/reports/(tabs)/+layout.svelte");
const { WaitingReportsState } = await import("#lib/stores/waiting-reports.svelte.ts");
const { session } = await import("#lib/stores/session.svelte.ts");

const id = (n: number) => `6b1a0000-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`;
const SEMESTER = { id: id(90), name: "Semester 2" };
const cell = (over: Partial<TrackerCell> = {}): TrackerCell => ({ narrative_status: null, delivery_state: null, send_on: null, progress: null, review: null, late: false, signed_off: false, waiting_for: WaitingRole.SE_TEACHER, waiting_for_me: false, trail: [], ...over });
const row = (n: number, name: string, report: Partial<TrackerCell> = {}, over: Partial<IepReportTrackerItem> = {}): IepReportTrackerItem => ({
  student: { id: id(n), full_name: name },
  class_name: `Grade ${n} Alpha`,
  unit_name: n < 7 ? "Primary" : "Junior High",
  se_teachers: [{ person_id: `p${n}`, name: `Teacher ${n}` }],
  document_id: id(n + 20),
  report: cell(report),
  ...over,
});
const WEEKS = [{ week_number: 1, start: "2026-12-01", end: "2026-12-06" }, { week_number: 2, start: "2026-12-07", end: "2026-12-13" }];
const tracker = (items: IepReportTrackerItem[], over: Partial<IepReportTracker> = {}): IepReportTracker => ({ month: "2026-12", kind: ReviewKind.IEP_MONTHLY, kinds: [ReviewKind.IEP_WEEKLY, ReviewKind.IEP_MONTHLY, ReviewKind.IEP_SEMESTER, ReviewKind.IEP_PROGRAM], weeks: WEEKS, week: null, semester: null, last_month: "2026-12", fill_deadline: null, items, ...over });
const waits = (over: Partial<WaitingIepReport> = {}): WaitingIepReport => ({ id: id(30), student: { id: id(1), full_name: "Alya Putri" }, kind: ReviewKind.IEP_MONTHLY, month: "2026-12", period_start: "2026-12-01", week: null, semester: null, act: WaitingAct.REVIEW, phase_name: "Editor Review", points: 0, since: "2026-12-30T02:00:00Z", ...over });
const submitted = { decision: TrackerDecision.SUBMITTED, actor_name: "Dewi Anggraini", at: "2026-12-28T07:10:00Z", phase: null, points: 0 };

const REVIEWER = [Permission.USE, Permission.IEP_READ, Permission.IEP_MANAGE];
const PRINCIPAL = [Permission.USE, Permission.IEP_READ, Permission.IEP_APPROVE];
const TEACHER = [Permission.USE, Permission.IEP_READ, Permission.IEP_WRITE];

afterEach(() => {
  session.user = null;
  attention.flags = {};
  goto.mockReset();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("who has which tab of Reports", () => {
  const { TAB_GENERAL: general, TAB_IEP: iep } = ReportTrackerText;
  it.each([
    ["no part in any report", [Permission.USE, Permission.IEP_READ, Permission.REPORT_READ], []],
    ["a teacher of classes", [Permission.USE, Permission.REPORT_WRITE], [general]],
    ["an editor", [Permission.USE, Permission.REPORT_REVIEW], [general]],
    ["an SE teacher", TEACHER, [iep]],
    ["an IEP coordinator", REVIEWER, [iep]],
    ["a principal who signs both", [...PRINCIPAL, Permission.REPORT_APPROVE], [general, iep]],
    ["a teacher of classes and of the IEP", [...TEACHER, Permission.REPORT_WRITE], [general, iep]],
  ])("%s", (_who, permissions, labels) => {
    expect(visibleReportTabs(permissions).map((tab) => tab.label)).toEqual(labels);
    const menu = visibleNavSections(permissions).flatMap((section) => section.items.map((item) => item.label));
    expect(menu.includes(NavLabel.REPORTS)).toBe(labels.length > 0);
    const parts = reportParts(permissions);
    expect(parts).toEqual({ classes: labels.includes(general), iep: labels.includes(iep) });
    // The address of a tab they do not have goes to the one they have.
    const home = labels.length === 0 ? Route.CLASSES : labels[0] === general ? Route.REPORTS : Route.REPORTS_IEP;
    expect(reportsRedirect(permissions, Route.REPORTS)).toBe(parts.classes ? null : home);
    expect(reportsRedirect(permissions, Route.REPORTS_IEP)).toBe(parts.iep ? null : home);
  });

  const children = createRawSnippet(() => ({ render: () => "<p>the tab</p>" }));
  const open = (permissions: string[], path: string) => {
    pageState.url = new URL(`http://app.test${path}`);
    session.user = validMe({ permissions });
    render(ReportsLayout, { children });
  };

  it("shows the tabs with two of them, and no row with one", () => {
    open([...REVIEWER, Permission.REPORT_MANAGE], "/reports/iep");
    expect(screen.getByRole("link", { name: iep })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: general })).toHaveAttribute("href", "/reports");
    document.body.innerHTML = "";
    open(REVIEWER, "/reports/iep");
    expect(screen.getByText("the tab")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: iep })).toBeNull();
    expect(goto).not.toHaveBeenCalled();
  });

  it("sends away whoever has no part in the tab, showing nothing of it", async () => {
    open(TEACHER, "/reports");
    await vi.waitFor(() => expect(goto).toHaveBeenCalledWith(Route.REPORTS_IEP, { replace: true }));
    expect(screen.queryByText("the tab")).toBeNull();
    goto.mockReset();
    open([Permission.USE, Permission.IEP_READ], "/reports/iep");
    await vi.waitFor(() => expect(goto).toHaveBeenCalledWith(Route.CLASSES, { replace: true }));
  });
});

describe("the documents of the IEP that wait for the person", () => {
  it.each([
    ["a review", waits(), { detail: "IEP Monthly · December 2026 · sent 30 Dec", badge: "Editor Review", action: "Review", href: `/iep/narrative/${id(30)}` }],
    ["a week", waits({ kind: ReviewKind.IEP_WEEKLY, phase_name: null, period_start: "2026-12-14", week: { week_number: 3, start: "2026-12-14", end: "2026-12-20" } }), { detail: "IEP Weekly · Week 3 December · sent 30 Dec", badge: "Review", href: `/iep/weekly/${id(1)}?week=2026-12-14` }],
    ["a Plan IEP, on the semester it is of", waits({ kind: ReviewKind.IEP_PROGRAM, semester: SEMESTER }), { detail: "Plan IEP · Semester 2 · sent 30 Dec", href: `/iep/plan-iep/${id(1)}?program=${id(30)}` }],
    ["a sign-off", waits({ act: WaitingAct.SIGN_OFF, phase_name: "Principal Sign-off" }), { detail: "IEP Monthly · December 2026 · reviewed 30 Dec", badge: "Principal Sign-off", action: "Open" }],
    ["a revision, where it is written", waits({ act: WaitingAct.REVISE, phase_name: null }), { detail: "IEP Monthly · December 2026 · sent back 30 Dec", badge: "Revision Requested", href: `/iep/monthly/${id(1)}?week=2026-12-01` }],
    ["the points of a Plan IEP", waits({ kind: ReviewKind.IEP_PROGRAM, semester: SEMESTER, act: WaitingAct.REVISE, phase_name: null, points: 2 }), { detail: "Plan IEP · Semester 2 · 2 points to revise" }],
  ])("tells %s", (_what, given, shown) => {
    expect(waitingIepRow(given)).toMatchObject({ title: "Alya Putri", ...shown });
  });

  it("puts the classes and the IEP in one list for the Dashboard, the longest waiting first, and tells the menu", async () => {
    const klass = (since: string) => ({ class: { id: id(50), name: "Grade 1 Alpha" }, kind: "MONTHLY", month: "2026-12", semester: null, act: "REVIEW", phase_name: null, points: 0, since });
    const fetch = mockApi({ [classReportsWaitingPath]: [ok([klass("2026-12-29T02:00:00Z")])], [iepReportWaitingPath]: [ok([waits({ since: "2026-12-20T02:00:00Z" }), waits({ id: id(31) })]), ok([])] });
    const both = new WaitingReportsState({ classes: true, iep: true });
    await both.load();
    expect(both.rows.map((item) => item.title)).toEqual(["Alya Putri", "Grade 1 Alpha", "Alya Putri"]);
    expect(attention.flags[AttentionKey.IEP_REPORTS]).toBe(2);
    fetch.mockClear();
    await new WaitingReportsState({ classes: false, iep: true }).load();
    expect(fetch.mock.calls.map(([url]) => String(url))).toEqual([iepReportWaitingPath]);
  });
});

describe("the columns, links and words of the tracker of the IEP", () => {
  const labels = (kind: IepTrackerKind) => iepTrackerColumns(kind).map((column) => column.label);

  it("has no sign-off for the weeks and no sending for a Plan IEP, in the columns and in the filter", () => {
    expect(labels(ReviewKind.IEP_MONTHLY)).toEqual(["Student", "Class", "SE Teacher", "Draft", "Review", "Sign-off", "Sent", "Waiting For"]);
    expect(labels(ReviewKind.IEP_WEEKLY)).not.toContain("Sign-off");
    expect(labels(ReviewKind.IEP_PROGRAM)).not.toContain("Sent");
    const states = (kind: IepTrackerKind) => trackerStatusOptions(statesNotOf(kind)).map((option) => option.label);
    expect(states(ReviewKind.IEP_WEEKLY)).not.toContain("Principal Sign-off");
    expect(states(ReviewKind.IEP_PROGRAM)).not.toContain("Sent");
    expect(states(ReviewKind.IEP_MONTHLY)).toEqual(expect.arrayContaining(["Principal Sign-off", "Sent"]));
  });

  it("counts cards or sections, says nothing of what is not asked for, and shows a report held back", () => {
    const writing = cell({ narrative_status: NarrativeStatus.DRAFT, progress: { done: 1, total: 3 } });
    expect(draftValue(writing, partsOf(ReviewKind.IEP_MONTHLY))).toEqual({ text: "1 of 3 cards" });
    expect(draftValue(writing, partsOf(ReviewKind.IEP_PROGRAM))).toEqual({ text: "1 of 3 sections" });
    expect(draftValue(cell({ waiting_for: null }))).toBeNull();
    expect(draftValue(cell())).toMatchObject({ badge: "Not Started" });
    const held = cell({ narrative_status: NarrativeStatus.APPROVED, waiting_for: null, delivery_state: IepDeliveryState.HELD });
    expect([sentValue(held), trackerState(held)]).toMatchObject([{ badge: "Held" }, "APPROVED"]);
  });

  it("takes a reviewer to the cards of a narrative, and everyone else to the page it is written on", () => {
    const at = (kind: IepTrackerKind, permissions: string[], over: Partial<IepReportTracker> = {}, document: string | null = id(21)) => iepRowHref(row(1, "Alya Putri", {}, { document_id: document }), tracker([], { kind, ...over }), permissions);
    expect(at(ReviewKind.IEP_MONTHLY, REVIEWER)).toBe(`/iep/narrative/${id(21)}`);
    expect(at(ReviewKind.IEP_MONTHLY, TEACHER)).toBe(`/iep/monthly/${id(1)}?week=2026-12-01`);
    expect(at(ReviewKind.IEP_MONTHLY, REVIEWER, {}, null)).toBe(`/iep/monthly/${id(1)}?week=2026-12-01`);
    expect(at(ReviewKind.IEP_WEEKLY, REVIEWER, { week: "2026-12-07" })).toBe(`/iep/weekly/${id(1)}?week=2026-12-07`);
    expect(at(ReviewKind.IEP_PROGRAM, REVIEWER)).toBe(`/iep/plan-iep/${id(1)}?program=${id(21)}`);
    expect(at(ReviewKind.IEP_PROGRAM, TEACHER, {}, null)).toBe(`/iep/plan-iep/${id(1)}`);
  });

  it("warns whoever sets the reports up of a kind without reviewers", () => {
    const review = (blocked: ReviewBlock) => ({ phase: 0, phase_name: null, phases: 1, blocked, reviewers: [], waiting_for_me: false, version: 1 });
    const items = [row(1, "Alya Putri", { review: review(ReviewBlock.NO_PHASES) }), row(2, "Budi", { review: review(ReviewBlock.NO_PHASES) }), row(8, "Citra", { review: review(ReviewBlock.NO_REVIEWER_LEFT) })];
    expect(iepSetupGaps(items, ReviewKind.IEP_MONTHLY, [Permission.REPORT_MANAGE])).toEqual([
      "Primary has no reviewers for the IEP Monthly report. 2 reports are waiting and cannot be approved yet.",
      "Junior High has a student whose reviewers all support them for the IEP Monthly report. 1 report is waiting and cannot be approved yet.",
    ]);
    expect(iepSetupGaps(items, ReviewKind.IEP_MONTHLY, REVIEWER)).toEqual([]);
  });
});

describe("/reports/iep", () => {
  const NONE = { [iepReportWaitingPath]: [ok([])] };
  const path = (search: { month?: string; kind?: string; week?: string } = {}) => iepReportTrackerPath({ month: "2026-12", kind: ReviewKind.IEP_MONTHLY, ...search });
  const renderAs = (permissions: string[], address = "/reports/iep") => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-31T03:00:00Z"));
    pageState.url = new URL(`http://app.test${address}`);
    session.user = validMe({ permissions });
    render(IepReportsPage);
  };
  const rowOf = (name: string) => within(screen.getByRole("row", { name: new RegExp(name) }));

  it("shows what waits and each student with every step of the report, and opens the rounds", async () => {
    mockApi({
      [iepReportWaitingPath]: [ok([waits()])],
      [path()]: [ok(tracker([row(1, "Alya Putri", { narrative_status: NarrativeStatus.APPROVED, signed_off: true, waiting_for: null, trail: [submitted] }, { se_teachers: [{ person_id: "a", name: "Dewi" }, { person_id: "b", name: "Rahma" }] }), row(2, "Budi")]))],
    });
    renderAs(REVIEWER);
    const list = await screen.findByRole("list", { name: WaitingReportsText.TITLE });
    expect(within(list).getAllByRole("listitem")).toHaveLength(1);
    await screen.findByRole("table", { name: ReportTrackerText.CAPTION_IEP });
    expect(rowOf("Alya Putri").getByText("Signed Off")).toBeInTheDocument();
    expect(rowOf("Alya Putri").getByRole("button", { name: /\+1/ })).toBeInTheDocument();
    expect(rowOf("Budi").getByText("Not Started")).toBeInTheDocument();
    expect(rowOf("Budi").getByText("SE Teacher")).toBeInTheDocument();
    expect(rowOf("Budi").getAllByText(ClassText.EMPTY_VALUE).length).toBeGreaterThan(0);
    await userEvent.click(rowOf("Alya Putri").getByRole("button", { name: /1 round/ }));
    expect(await screen.findByText(/Dewi Anggraini/)).toBeInTheDocument();
  });

  it("filters, changes the kind with the week the server picks, and forgets a status when the kind changes", async () => {
    const { IepReportTrackerState } = await import("#lib/stores/iep-report-tracker.svelte.ts");
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-31T03:00:00Z"));
    const fetch = mockApi({
      [path()]: [ok(tracker([row(1, "Alya Putri"), row(8, "Budi", { waiting_for_me: true })], { last_month: "2027-01" }))],
      [path({ kind: ReviewKind.IEP_WEEKLY })]: [ok(tracker([row(1, "Alya Putri")], { kind: ReviewKind.IEP_WEEKLY, week: "2026-12-07", last_month: "2027-01" }))],
      [path({ month: "2027-01", kind: ReviewKind.IEP_WEEKLY })]: [ok(tracker([], { month: "2027-01", last_month: "2027-01" }))],
    });
    const state = new IepReportTrackerState();
    expect(state.canNext).toBe(false);
    await state.load();
    expect(state.canNext).toBe(true);
    state.setFilters({ status: "WAITING_FOR_ME" });
    expect(state.filtered.map((item) => item.student.full_name)).toEqual(["Budi"]);
    state.setKind(ReviewKind.IEP_WEEKLY);
    expect([state.filtersChanged, state.week]).toEqual([false, null]);
    await vi.waitFor(() => expect(state.week).toBe("2026-12-07"));
    expect(state.weeks.map((option) => option.label.split(" · ")[0])).toEqual(["Week 1", "Week 2"]);
    // The month ahead does not have the kind: the server shows the monthly one.
    state.step(1);
    await vi.waitFor(() => expect(state.kind).toBe(ReviewKind.IEP_MONTHLY));
    expect(state.canNext).toBe(false);
    const asked = fetch.mock.calls.length;
    state.step(1);
    state.setKind("CLASS_REPORT");
    expect(fetch.mock.calls.length).toBe(asked);
  });

  it("gives an SE teacher their students without the filters of a reviewer, on the month and week of the address", async () => {
    mockApi({ ...NONE, [path({ month: "2026-11", kind: ReviewKind.IEP_WEEKLY, week: "2026-11-02" })]: [ok(tracker([row(1, "Alya Putri", { waiting_for: null })], { month: "2026-11", kind: ReviewKind.IEP_WEEKLY, weeks: [{ week_number: 1, start: "2026-11-02", end: "2026-11-08" }], week: "2026-11-02" }))] });
    renderAs(TEACHER, "/reports/iep?month=2026-11&kind=IEP_WEEKLY&week=2026-11-02");
    await screen.findByRole("table");
    expect(rowOf("Alya Putri").getByRole("link", { name: "Alya Putri" })).toHaveAttribute("href", `/iep/weekly/${id(1)}?week=2026-11-02`);
    expect(rowOf("Alya Putri").queryByText("Not Started")).toBeNull();
    expect(screen.queryByText(ClassTableText.ALL_UNITS)).toBeNull();
    expect(screen.queryByRole("list", { name: WaitingReportsText.TITLE })).toBeNull();
  });

  it("offers to try again when the list cannot be read", async () => {
    mockApi({ ...NONE, [path()]: [{ status: 503, body: {} }] });
    renderAs(PRINCIPAL);
    expect(await screen.findByText(ReportTrackerText.FAILED_IEP)).toBeInTheDocument();
  });
});
