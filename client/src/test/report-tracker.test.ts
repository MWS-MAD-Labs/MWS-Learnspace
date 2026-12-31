import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NavLabel } from "#lib/constants/copy.ts";
import { visibleNavSections } from "#lib/utils/navigation.ts";
import { ClassFilterValue } from "#lib/constants/academic.ts";
import { classReportsWaitingPath, classReportTrackerPath, narrativesApprovePath } from "#lib/constants/api.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { NarrativeKind, NarrativeStatus, ReviewBlock } from "#lib/constants/class-narrative.ts";
import { ClassReportDeliveryState, ReportTrackerText, TrackerDecision, TrackerState, WaitingAct, WaitingReportsText, WaitingRole } from "#lib/constants/class-report.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { Route } from "#lib/constants/routes.ts";
import { approvalOf, canSeeReports, canTrackReports, draftValue, filterTracker, reviewValue, rowApprovals, rowHref, sentValue, setupGaps, signOffValue, trackerColumns, TrackerFilter, trackerHref, trackerReportLabel, trackerState, trackerStatusOptions, trailItems, waitingValue } from "#lib/utils/report-tracker.ts";
import { waitingRow } from "#lib/utils/waiting-reports.ts";
import type { ReportTrackerCell, ReportTrackerItem, WaitingReport } from "#lib/validation/class-report.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";

const { goto } = vi.hoisted(() => ({ goto: vi.fn() }));
vi.mock("$app/navigation", () => ({ goto }));
const pageState = vi.hoisted(() => ({ url: new URL("http://app.test/reports") }));
vi.mock("$app/state", () => ({ page: pageState }));

const { default: ReportsPage } = await import("../routes/(app)/reports/+page.svelte");
const { ReportTrackerState } = await import("#lib/stores/report-tracker.svelte.ts");
const { session } = await import("#lib/stores/session.svelte.ts");

const SEMESTER = { id: "5e3a0000-0000-4000-8000-000000000001", name: "Semester 1" };
const empty: ReportTrackerCell = { narrative_status: null, delivery_state: null, send_on: null, progress: null, review: null, late: false, signed_off: false, waiting_for: WaitingRole.HOMEROOM, waiting_for_me: false, trail: [] };
const cell = (overrides: Partial<ReportTrackerCell>): ReportTrackerCell => ({ ...empty, ...overrides });
const item = (n: number, report: Partial<ReportTrackerCell>, extra: Partial<ReportTrackerItem> = {}): ReportTrackerItem => ({
  class: { id: `7c1e0000-0000-4000-8000-00000000000${n}`, name: `Grade ${n} Alpha`, grade_name: `Grade ${n}`, unit_name: n < 7 ? "Primary" : "Junior High" },
  homeroom: [{ person_id: `p${n}`, name: `Teacher ${n}` }],
  kind: NarrativeKind.MONTHLY,
  semester: null,
  report: cell(report),
  ...extra,
});
const review = (over: Partial<NonNullable<ReportTrackerCell["review"]>> = {}) => ({ phase: 0, phase_name: null, phases: 2, blocked: null, reviewers: [{ id: "5b000000-0000-4000-8000-000000000001", name: "Dian Puspita" }], waiting_for_me: false, version: 3, ...over });
const event = (decision: TrackerDecision, at: string, over: Partial<ReportTrackerCell["trail"][number]> = {}) => ({ decision, actor_name: "Dewi Anggraini", at, phase: null, points: 0, ...over });
const mid = { kind: NarrativeKind.MID_SEMESTER, semester: SEMESTER };

describe("where a report stands", () => {
  it.each([
    [empty, TrackerState.NOT_STARTED],
    [cell({ narrative_status: NarrativeStatus.DRAFT }), TrackerState.WRITING],
    [cell({ narrative_status: NarrativeStatus.REVISION_REQUESTED }), TrackerState.REVISION],
    [cell({ narrative_status: NarrativeStatus.EDITOR_REVIEW }), TrackerState.EDITOR_REVIEW],
    [cell({ narrative_status: NarrativeStatus.EDITOR_REVIEW, review: review({ phase: 1 }) }), TrackerState.SIGN_OFF],
    [cell({ narrative_status: NarrativeStatus.EDITOR_REVIEW, review: review({ phases: 1 }) }), TrackerState.EDITOR_REVIEW],
    [cell({ narrative_status: NarrativeStatus.APPROVED }), TrackerState.APPROVED],
    [cell({ narrative_status: NarrativeStatus.APPROVED, delivery_state: ClassReportDeliveryState.SCHEDULED }), TrackerState.APPROVED],
    [cell({ narrative_status: NarrativeStatus.APPROVED, delivery_state: ClassReportDeliveryState.SENT }), TrackerState.SENT],
    [cell({ narrative_status: NarrativeStatus.APPROVED, delivery_state: ClassReportDeliveryState.FAILED }), TrackerState.SEND_FAILED],
  ])("reads %o as %s", (given, state) => {
    expect(trackerState(given)).toBe(state);
  });

  const status = NarrativeStatus;
  const TRAIL = [event(TrackerDecision.SUBMITTED, "2026-12-28T07:10:00Z"), event(TrackerDecision.REVISION_REQUESTED, "2026-12-29T02:00:00Z", { phase: 0, points: 3 }), event(TrackerDecision.SUBMITTED, "2026-12-29T04:00:00Z"), event(TrackerDecision.APPROVED, "2026-12-29T05:00:00Z", { phase: 0 })];

  it("tells how far it is written, and whether it was sent late", () => {
    expect(draftValue(empty)).toMatchObject({ badge: "Not Started" });
    expect(draftValue(cell({ narrative_status: status.DRAFT, progress: { done: 6, total: 8 } }))).toEqual({ text: "6 of 8 sections" });
    expect(draftValue(cell({ narrative_status: status.EDITOR_REVIEW }))).toMatchObject({ badge: "Submitted" });
    expect(draftValue(cell({ narrative_status: status.EDITOR_REVIEW, late: true }))).toMatchObject({ badge: "Submitted Late" });
  });

  it("shows the review as a badge while it goes on, then as the rounds it took", () => {
    expect([empty, cell({ narrative_status: status.DRAFT, trail: TRAIL })].map(reviewValue)).toEqual([null, null]);
    expect(reviewValue(cell({ narrative_status: status.EDITOR_REVIEW, review: review() }))).toMatchObject({ badge: "In Review" });
    expect(reviewValue(cell({ narrative_status: status.REVISION_REQUESTED }))).toMatchObject({ badge: "Revision" });
    expect(reviewValue(cell({ narrative_status: status.EDITOR_REVIEW, review: review({ phase: 1 }), trail: TRAIL }))).toEqual({ rounds: "2 rounds" });
    expect(reviewValue(cell({ narrative_status: status.APPROVED, trail: TRAIL.slice(0, 1) }))).toEqual({ rounds: "1 round" });
    expect(reviewValue(cell({ narrative_status: status.APPROVED }))).toEqual({ text: "Approved" });
  });

  it("calls a report signed off only when somebody signed it", () => {
    expect(signOffValue(cell({ narrative_status: status.EDITOR_REVIEW, review: review() }))).toBeNull();
    expect(signOffValue(cell({ narrative_status: status.EDITOR_REVIEW, review: review({ phase: 1 }) }))).toMatchObject({ badge: "Waiting" });
    expect(signOffValue(cell({ narrative_status: status.APPROVED, signed_off: true }))).toMatchObject({ badge: "Signed Off" });
    expect(signOffValue(cell({ narrative_status: status.APPROVED }))).toMatchObject({ badge: "Approved" });
  });

  it("gives the day it was sent, a day to come only in the tooltip, and a sending that failed", () => {
    const sent = (delivery_state: ClassReportDeliveryState) => sentValue(cell({ delivery_state, send_on: "2026-12-30" }));
    expect(sentValue(empty)).toBeNull();
    expect(sent(ClassReportDeliveryState.SENT)).toEqual({ text: "30 Dec" });
    expect(sent(ClassReportDeliveryState.SCHEDULED)).toMatchObject({ badge: "Scheduled", title: "Sends on 30 Dec 2026" });
    expect(sent(ClassReportDeliveryState.FAILED)).toMatchObject({ badge: "Send Failed" });
  });

  it("names who has it, with the names or the reason in the tooltip", () => {
    expect(waitingValue(cell({ waiting_for: null }))).toBeNull();
    expect(waitingValue(cell({ waiting_for: WaitingRole.SUBJECT_TEACHER }))).toEqual({ text: "Subject Teacher", title: undefined });
    expect(waitingValue(cell({ waiting_for: WaitingRole.EDITOR, review: review() }))).toEqual({ text: "Editor", title: "Waiting for Dian Puspita" });
    expect(waitingValue(cell({ waiting_for: WaitingRole.PRINCIPAL, waiting_for_me: true, review: review() }))).toMatchObject({ text: "You" });
    for (const [blocked, tip] of [[ReviewBlock.NO_PHASES, "No review phases set"], [ReviewBlock.NO_SIGN_OFF, "Nobody set to sign off"], [ReviewBlock.NO_REVIEWER_LEFT, "No reviewer left: every reviewer of this phase teaches the class"]] as const)
      expect(waitingValue(cell({ waiting_for: WaitingRole.REPORT_SETUP, review: review({ blocked, reviewers: [] }) }))).toEqual({ text: "Report Setup", title: tip });
  });

  it("tells the rounds of a report with who, when and the day it was due", () => {
    expect(trailItems(cell({ late: true, trail: TRAIL }), "2026-12-26").map((row) => row.label)).toEqual(["Submitted late", "Revision requested, 3 points", "Sent again", "Approved"]);
    const hints = trailItems(cell({ late: true, trail: TRAIL }), "2026-12-26").map((row) => row.hint);
    expect(hints[0]).toMatch(/^Dewi Anggraini · .*14[:.]10.* · due 26 Dec$/);
    expect(hints[1]).toMatch(/Round 1$/);
    expect(hints[3]).toMatch(/Round 2$/);
    expect(trailItems(cell({ signed_off: true, trail: [...TRAIL, event(TrackerDecision.APPROVED, "2026-12-30T05:00:00Z", { phase: 1 })] }), null).map((row) => row.label).slice(-2)).toEqual(["Approved", "Signed Off"]);
  });

  it("warns whoever sets the reports up of a unit without reviewers, and nobody else", () => {
    const blocked = (n: number) => item(n, { review: review({ blocked: ReviewBlock.NO_PHASES }) });
    const items = [blocked(7), blocked(8), blocked(1), item(2, { review: review() })];
    expect(setupGaps(items, [Permission.REPORT_MANAGE])).toEqual(["Junior High has no reviewers for the Monthly report. 2 reports are waiting and cannot be approved yet.", "Primary has no reviewers for the Monthly report. 1 report is waiting and cannot be approved yet."]);
    expect(setupGaps(items, [Permission.REPORT_REVIEW, Permission.REPORT_APPROVE])).toEqual([]);
  });
});

describe("the reports that wait for the person", () => {
  const waiting = (over: Partial<WaitingReport>): WaitingReport => ({ class: { id: "7c1e0000-0000-4000-8000-000000000001", name: "Grade 1 Alpha" }, kind: NarrativeKind.MONTHLY, month: "2026-12", semester: null, act: WaitingAct.REVIEW, phase_name: null, points: 0, since: "2026-12-29T18:00:00Z", ...over });

  it("says what each asks, since the day at school, and opens the page to do it on", () => {
    const [read, sign, revise] = [waiting({}), waiting({ act: WaitingAct.SIGN_OFF, phase_name: "Principal Sign-off" }), waiting({ act: WaitingAct.REVISE, points: 3 })].map(waitingRow);
    expect(read).toMatchObject({ detail: "Monthly Report · December 2026 · sent 30 Dec", badge: "Editor Review", action: "Review", href: "/reports/7c1e0000-0000-4000-8000-000000000001?kind=MONTHLY&month=2026-12" });
    expect(sign).toMatchObject({ detail: "Monthly Report · December 2026 · reviewed 30 Dec", badge: "Principal Sign-off", action: "Open" });
    expect(revise).toMatchObject({ detail: "Monthly Report · December 2026 · 3 points to revise", badge: "Revision Requested", action: "Open", href: "/classes/7c1e0000-0000-4000-8000-000000000001/monthly-report?month=2026-12&view=narrative" });
    expect(waitingRow(waiting({ act: WaitingAct.REVISE, points: 1 })).detail).toContain("1 point to revise");
    expect(waitingRow(waiting({ act: WaitingAct.REVISE })).detail).toContain("sent back 30 Dec");
    expect(waitingRow(waiting({ ...mid, month: "2026-09", since: null })).detail).toBe("Mid Semester Report · Semester 1");
  });
});

describe("the columns, links, counts and filters of the tracker", () => {
  it("names the one report of the month: the monthly one by its month, a Mid Semester or Semester one by its semester", () => {
    expect(trackerColumns(true).map((column) => column.label)).toEqual(["Select", "Class", "Homeroom", "Draft", "Review", "Sign-off", "Sent", "Waiting For"]);
    expect(trackerColumns(false)[0]!.label).toBe("Class");
    expect(trackerReportLabel("2026-11", NarrativeKind.MONTHLY, null)).toBe("Monthly · November");
    expect(trackerReportLabel("2026-09", NarrativeKind.MID_SEMESTER, SEMESTER)).toBe("Mid Semester 1");
    expect(trackerReportLabel("2026-12", NarrativeKind.SEMESTER, SEMESTER)).toBe("Semester 1");
  });

  it("takes a teacher to where they write, and a reviewer to where they read", () => {
    const row = item(1, {});
    expect(rowHref(row, "2026-11", [Permission.REPORT_WRITE])).toBe(`/classes/${row.class.id}/monthly-report?month=2026-11&view=narrative`);
    expect(rowHref(row, "2026-11", [Permission.REPORT_WRITE, Permission.REPORT_REVIEW])).toBe(trackerHref(row, "2026-11"));
    // A reviewer who also has a revision to do in the class.
    expect(rowHref(item(1, { waiting_for_me: true }), "2026-11", [Permission.REPORT_WRITE, Permission.REPORT_REVIEW])).toContain("/monthly-report");
  });

  it("opens the narrative of the class for the report of the month", () => {
    const monthly = item(1, {});
    expect(trackerHref(monthly, "2026-11")).toBe(`/reports/${monthly.class.id}?kind=MONTHLY&month=2026-11`);
    const period = item(1, {}, mid);
    expect(trackerHref(period, "2026-09")).toBe(`/reports/${period.class.id}?kind=MID_SEMESTER&semester=${SEMESTER.id}&month=2026-09`);
  });

  it("filters by unit and the status of the monthly report", () => {
    const items = [item(1, { narrative_status: NarrativeStatus.DRAFT }), item(2, {}), item(7, { narrative_status: NarrativeStatus.DRAFT })];
    const all = { unit: ClassFilterValue.ALL, status: ClassFilterValue.ALL };
    expect(filterTracker(items, { ...all, status: TrackerState.WRITING }).map((row) => row.class.grade_name)).toEqual(["Grade 1", "Grade 7"]);
    expect(filterTracker(items, { ...all, unit: "Junior High" })).toHaveLength(1);
  });

  it("filters to the narratives waiting for this reviewer, offered right after All Statuses", () => {
    const waits = (mine: boolean) => ({ phase: 0, phase_name: null, phases: 1, blocked: null, reviewers: [], waiting_for_me: mine, version: 1 });
    const items = [item(1, { narrative_status: NarrativeStatus.EDITOR_REVIEW, review: waits(true), waiting_for_me: true }), item(2, { narrative_status: NarrativeStatus.EDITOR_REVIEW, review: waits(false) }), item(7, {})];
    const all = { unit: ClassFilterValue.ALL, status: ClassFilterValue.ALL };
    expect(filterTracker(items, { ...all, status: TrackerFilter.WAITING_FOR_ME }).map((row) => row.class.grade_name)).toEqual(["Grade 1"]);
    expect(trackerStatusOptions().slice(0, 2).map((option) => option.label)).toEqual(["All Statuses", "Waiting for Me"]);
  });
});

describe("the narratives of the tracker approved together", () => {
  const waiting = { phase: 0, phase_name: null, phases: 1, blocked: null, reviewers: [], waiting_for_me: true, version: 4 };

  it("takes the narrative of the month when it waits for this reviewer, by the month or by the semester", () => {
    const monthly = item(1, { narrative_status: NarrativeStatus.EDITOR_REVIEW, review: waiting });
    expect(approvalOf(monthly, "2026-11")).toEqual({ class_id: monthly.class.id, kind: "MONTHLY", key: "2026-11", expected_version: 4 });
    const period = item(2, { narrative_status: NarrativeStatus.EDITOR_REVIEW, review: { ...waiting, version: 9 } }, mid);
    expect(approvalOf(period, "2026-09")).toEqual({ class_id: period.class.id, kind: "MID_SEMESTER", key: SEMESTER.id, expected_version: 9 });
    expect(approvalOf(item(3, { narrative_status: NarrativeStatus.EDITOR_REVIEW, review: { ...waiting, waiting_for_me: false } }), "2026-11")).toBeNull();
    expect(rowApprovals(item(4, { narrative_status: NarrativeStatus.DRAFT }), "2026-11")).toEqual([]);
  });
});

describe("who has the Reports page", () => {
  it.each([
    [[Permission.USE], false, false],
    [[Permission.USE, Permission.STUDENTS_READ_ALL, Permission.REPORT_READ], false, false],
    [[Permission.USE, Permission.REPORT_READ, Permission.REPORT_WRITE], true, false],
    [[Permission.USE, Permission.REPORT_MANAGE], true, true],
    [[Permission.USE, Permission.REPORT_APPROVE], true, true],
    [[Permission.USE, Permission.REPORT_READ, Permission.REPORT_REVIEW], true, true],
  ])("%o: the page %s, the filters of a reviewer %s", (permissions, page, reviews) => {
    expect([canSeeReports(permissions), canTrackReports(permissions)]).toEqual([page, reviews]);
    const menu = visibleNavSections(permissions).flatMap((section) => section.items.map((entry) => entry.label));
    expect(menu.includes(NavLabel.REPORTS)).toBe(page);
  });
});

describe("/reports", () => {
  afterEach(() => {
    session.user = null;
    pageState.url = new URL("http://app.test/reports");
    goto.mockReset();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const renderAs = (permissions: string[]) => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-10T03:00:00Z"));
    session.user = validMe({ permissions });
    render(ReportsPage);
  };

  const waitingNone = { [classReportsWaitingPath]: [ok([])] };
  const rowOf = (name: string) => within(screen.getByRole("row", { name: new RegExp(name) }));

  it("shows each class with every step of its report, and opens the rounds of its review", async () => {
    const trail = [event(TrackerDecision.SUBMITTED, "2026-12-08T03:00:00Z")];
    const rows = [item(1, { narrative_status: NarrativeStatus.DRAFT, progress: { done: 5, total: 8 } }), item(2, { narrative_status: NarrativeStatus.APPROVED, signed_off: true, delivery_state: ClassReportDeliveryState.SENT, send_on: "2026-12-09", waiting_for: null, trail })];
    mockApi({ ...waitingNone, [classReportTrackerPath("2026-12")]: [ok({ month: "2026-12", fill_deadline: null, items: rows })] });
    renderAs([Permission.USE, Permission.REPORT_MANAGE]);

    const table = await screen.findByRole("table", { name: ReportTrackerText.CAPTION });
    const texts = (role: "columnheader" | "cell", scope = within(table)) => scope.getAllByRole(role).map((cellOf) => cellOf.textContent?.trim());
    expect(texts("columnheader")).toEqual(["Class", "Homeroom", "Draft", "Review", "Sign-off", "Sent", "Waiting For"]);
    expect(texts("cell", rowOf("Grade 1 Alpha"))).toEqual(["Grade 1 Alpha", "Teacher 1", "5 of 8 sections", "-", "-", "-", "Homeroom"]);
    expect(texts("cell", rowOf("Grade 2 Alpha"))).toEqual(["Grade 2 Alpha", "Teacher 2", "Submitted", "1 round", "Signed Off", "9 Dec", "-"]);
    expect(screen.getByText("Monthly · December")).toBeInTheDocument();
    // Nothing waits, so there is no list and nothing to tick.
    expect(screen.queryByRole("list", { name: WaitingReportsText.TITLE })).toBeNull();
    expect(screen.queryByRole("checkbox")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "1 round" }));
    expect(within(screen.getByRole("dialog", { name: "Review · Grade 2 Alpha" })).getByText("Submitted")).toBeInTheDocument();
  });

  it("gives a teacher their classes and what they have to revise, without the filters of a reviewer", async () => {
    const row = item(1, { narrative_status: NarrativeStatus.REVISION_REQUESTED, waiting_for_me: true });
    mockApi({
      [classReportsWaitingPath]: [ok([{ class: { id: row.class.id, name: row.class.name }, kind: "MONTHLY", month: "2026-12", semester: null, act: "REVISE", phase_name: null, points: 2, since: null }])],
      [classReportTrackerPath("2026-12")]: [ok({ month: "2026-12", fill_deadline: null, items: [row] })],
    });
    renderAs([Permission.USE, Permission.REPORT_READ, Permission.REPORT_WRITE]);
    await screen.findByRole("table", { name: ReportTrackerText.CAPTION });
    expect(screen.queryByText("All Units")).toBeNull();
    expect(rowOf("Grade 1 Alpha").getByText("You")).toBeInTheDocument();
    const list = within(await screen.findByRole("list", { name: WaitingReportsText.TITLE }));
    await userEvent.click(list.getByRole("button", { name: /^Open Grade 1 Alpha/ }));
    expect(goto).toHaveBeenCalledWith(`/classes/${row.class.id}/monthly-report?month=2026-12&view=narrative`);
  });

  it("opens the month of the address, and never one ahead", async () => {
    pageState.url = new URL("http://app.test/reports?month=2026-10");
    mockApi({ ...waitingNone, [classReportTrackerPath("2026-10")]: [ok({ month: "2026-10", items: [item(1, {})] })] });
    renderAs([Permission.USE, Permission.REPORT_MANAGE]);
    expect(await screen.findByText("Monthly · October")).toBeInTheDocument();
    expect([new ReportTrackerState("2027-03").month, new ReportTrackerState(null).month]).toEqual(["2026-12", "2026-12"]);
  });

  it("ticks a class at the left to approve what waits in it, together after a confirmation, and marks one that was not", async () => {
    const waiting = { phase: 0, phase_name: null, phases: 1, blocked: null, reviewers: [], waiting_for_me: true, version: 4 };
    const first = [item(1, { narrative_status: NarrativeStatus.EDITOR_REVIEW, review: waiting, waiting_for_me: true }), item(2, { narrative_status: NarrativeStatus.EDITOR_REVIEW, review: { ...waiting, version: 6 }, waiting_for_me: true }), item(3, { narrative_status: NarrativeStatus.DRAFT })];
    const after = [item(1, { narrative_status: NarrativeStatus.APPROVED, waiting_for: null }), first[1]!, first[2]!];
    const fetch = mockApi({
      [classReportsWaitingPath]: [ok([]), ok([])],
      [classReportTrackerPath("2026-12")]: [ok({ month: "2026-12", items: first }), ok({ month: "2026-12", items: after })],
      [narrativesApprovePath()]: [
        ok([
          { class_id: first[0]!.class.id, kind: "MONTHLY", key: "2026-12", approved: true, error: null },
          { class_id: first[1]!.class.id, kind: "MONTHLY", key: "2026-12", approved: false, error: "Every student needs a formal photo" },
        ]),
      ],
    });
    renderAs([Permission.USE, Permission.REPORT_MANAGE]);
    await screen.findByRole("table", { name: ReportTrackerText.CAPTION });
    expect(screen.queryByText("1 selected")).toBeNull();
    expect(screen.getByRole("checkbox", { name: "Select Grade 3 Alpha" })).toBeDisabled();
    const approve = screen.getByRole("button", { name: ReportTrackerText.APPROVE_SELECTED });
    expect(approve).toBeDisabled();

    // Cancelled: nothing is sent.
    await userEvent.click(screen.getByRole("checkbox", { name: "Select Grade 1 Alpha" }));
    const ask = vi.spyOn(confirm, "ask").mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    await userEvent.click(approve);
    const posts = () => (fetch.mock.calls as unknown as [unknown, RequestInit | undefined][]).filter(([url, init]) => String(url) === narrativesApprovePath() && init?.method === "POST");
    expect(posts()).toHaveLength(0);

    await userEvent.click(screen.getByRole("checkbox", { name: "Select Grade 2 Alpha" }));
    await userEvent.click(approve);
    ask.mockRestore();
    expect(JSON.parse(String(posts()[0]![1]!.body))).toEqual({
      items: [
        { class_id: first[0]!.class.id, kind: "MONTHLY", key: "2026-12", expected_version: 4 },
        { class_id: first[1]!.class.id, kind: "MONTHLY", key: "2026-12", expected_version: 6 },
      ],
    });
    await vi.waitFor(() => expect(rowOf("Grade 1 Alpha").getAllByText("Approved").length).toBeGreaterThan(0));
    // Read again after the decision, as the table is.
    expect(fetch.mock.calls.filter(([url]) => String(url) === classReportsWaitingPath)).toHaveLength(2);
    expect(screen.getAllByTitle("Every student needs a formal photo")).toHaveLength(1);
    expect(screen.getByRole("checkbox", { name: "Select Grade 1 Alpha" })).toBeDisabled();
    expect(screen.getByRole("checkbox", { name: "Select Grade 2 Alpha" })).not.toBeChecked();
  });

  it("calls it signing off when all that waits is at the sign-off", async () => {
    const signs = item(1, { narrative_status: NarrativeStatus.EDITOR_REVIEW, review: review({ phase: 1, waiting_for_me: true }), waiting_for_me: true });
    mockApi({ ...waitingNone, [classReportTrackerPath("2026-12")]: [ok({ month: "2026-12", items: [signs, item(2, {})] })] });
    renderAs([Permission.USE, Permission.REPORT_APPROVE]);
    expect(await screen.findByRole("button", { name: ReportTrackerText.SIGN_OFF_SELECTED })).toBeDisabled();
    await userEvent.click(screen.getByRole("checkbox", { name: "Select Grade 1 Alpha" }));
    expect(screen.getByText("1 selected")).toBeInTheDocument();
  });

  it("goes back a month and cannot go past this one", async () => {
    const fetch = mockApi({
      [classReportsWaitingPath]: [ok([]), ok([])],
      [classReportTrackerPath("2026-12")]: [ok({ month: "2026-12", items: [item(1, {})] })],
      [classReportTrackerPath("2026-11")]: [ok({ month: "2026-11", items: [item(1, { narrative_status: NarrativeStatus.APPROVED })] })],
    });
    renderAs([Permission.USE, Permission.REPORT_APPROVE]);
    await screen.findByRole("table", { name: ReportTrackerText.CAPTION });
    expect(screen.getByRole("button", { name: ReportTrackerText.NEXT_MONTH })).toBeDisabled();

    await userEvent.click(screen.getByRole("button", { name: ReportTrackerText.PREVIOUS_MONTH }));
    expect(await screen.findByText("Monthly · November")).toBeInTheDocument();
    expect(fetch.mock.calls.map(([url]) => String(url))).toContain(classReportTrackerPath("2026-11"));
  });

  it("sends someone with no part in the reports back to the classes", async () => {
    mockApi({});
    renderAs([Permission.USE, Permission.REPORT_READ]);
    await vi.waitFor(() => expect(goto).toHaveBeenCalledWith(Route.CLASSES, { replace: true }));
    expect(screen.queryByRole("table")).toBeNull();
  });
});
