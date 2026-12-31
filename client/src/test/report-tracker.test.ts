import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ClassFilterValue } from "#lib/constants/academic.ts";
import { classReportTrackerPath, narrativesApprovePath } from "#lib/constants/api.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { NarrativeKind, NarrativeStatus, ReviewBlock } from "#lib/constants/class-narrative.ts";
import { ClassesView, ClassReportDeliveryState, ReportTrackerText, TrackerState } from "#lib/constants/class-report.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { Route } from "#lib/constants/routes.ts";
import { approvalOf, classesViews, rowApprovals, filterTracker, TrackerFilter, trackerStatusOptions, trackerColumns, trackerHref, trackerState, trackerStats, trackerTip, viewOfPath } from "#lib/utils/report-tracker.ts";
import type { ReportTrackerCell, ReportTrackerItem } from "#lib/validation/class-report.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";

const { goto } = vi.hoisted(() => ({ goto: vi.fn() }));
vi.mock("$app/navigation", () => ({ goto }));

const { default: ReportsPage } = await import("../routes/(app)/classes/(overview)/reports/+page.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");

const SEMESTER = { id: "5e3a0000-0000-4000-8000-000000000001", name: "Semester 1" };
const empty: ReportTrackerCell = { narrative_status: null, delivery_state: null, send_on: null, progress: null, review: null };
const cell = (overrides: Partial<ReportTrackerCell>): ReportTrackerCell => ({ ...empty, ...overrides });
const item = (n: number, report: Partial<ReportTrackerCell>, extra: Partial<ReportTrackerItem> = {}): ReportTrackerItem => ({
  class: { id: `7c1e0000-0000-4000-8000-00000000000${n}`, name: `Grade ${n} Alpha`, grade_name: `Grade ${n}`, unit_name: n < 7 ? "Primary" : "Junior High" },
  homeroom: [{ person_id: `p${n}`, name: `Teacher ${n}` }],
  kind: NarrativeKind.MONTHLY,
  semester: null,
  report: cell(report),
  ...extra,
});
const mid = { kind: NarrativeKind.MID_SEMESTER, semester: SEMESTER };

describe("the badge of a report in the tracker", () => {
  it.each([
    [empty, TrackerState.NOT_STARTED],
    [cell({ narrative_status: NarrativeStatus.DRAFT }), TrackerState.WRITING],
    [cell({ narrative_status: NarrativeStatus.REVISION_REQUESTED }), TrackerState.REVISION],
    [cell({ narrative_status: NarrativeStatus.EDITOR_REVIEW }), TrackerState.EDITOR_REVIEW],
    [cell({ narrative_status: NarrativeStatus.APPROVED }), TrackerState.APPROVED],
    [cell({ narrative_status: NarrativeStatus.APPROVED, delivery_state: ClassReportDeliveryState.SCHEDULED }), TrackerState.APPROVED],
    [cell({ narrative_status: NarrativeStatus.APPROVED, delivery_state: ClassReportDeliveryState.SENT }), TrackerState.SENT],
    [cell({ narrative_status: NarrativeStatus.APPROVED, delivery_state: ClassReportDeliveryState.FAILED }), TrackerState.SEND_FAILED],
  ])("reads %o as %s", (given, state) => {
    expect(trackerState(given)).toBe(state);
  });

  it("tells in the tooltip how far it is written, who has it, and when it goes out", () => {
    expect(trackerTip(cell({ narrative_status: NarrativeStatus.DRAFT, progress: { done: 5, total: 8 } }))).toBe("5 of 8 subjects done");
    expect(trackerTip(cell({ narrative_status: NarrativeStatus.REVISION_REQUESTED, progress: { done: 0, total: 8 } }))).toBe("Sent back to the teachers · 0 of 8 subjects done");
    const review = { phase: 1, phase_name: null, phases: 2, blocked: null, reviewers: [{ id: "5b000000-0000-4000-8000-000000000001", name: "Dian Puspita" }], waiting_for_me: false, version: 3 };
    expect(trackerTip(cell({ narrative_status: NarrativeStatus.EDITOR_REVIEW, review }))).toBe("Phase 2 of 2 · Waiting for Dian Puspita");
    expect(trackerTip(cell({ narrative_status: NarrativeStatus.EDITOR_REVIEW, review: { ...review, waiting_for_me: true } }))).toBe("Phase 2 of 2 · Waiting for you");
    expect(trackerTip(cell({ narrative_status: NarrativeStatus.EDITOR_REVIEW, review: { phase: 0, phase_name: null, phases: 1, blocked: null, reviewers: [], waiting_for_me: false, version: 3 } }))).toBe("Waiting for the editor");
    expect(trackerTip(cell({ narrative_status: NarrativeStatus.EDITOR_REVIEW, review: { phase: 1, phase_name: "Principal Sign-off", phases: 2, blocked: null, reviewers: [], waiting_for_me: true, version: 3 } }))).toContain("Principal Sign-off");
    expect(trackerTip(cell({ narrative_status: NarrativeStatus.EDITOR_REVIEW, review: { phase: 0, phase_name: null, phases: 1, blocked: ReviewBlock.NO_PHASES, reviewers: [], waiting_for_me: false, version: 3 } }))).toContain("No review phases set");
    expect(trackerTip(cell({ narrative_status: NarrativeStatus.EDITOR_REVIEW, review: { phase: 0, phase_name: null, phases: 1, blocked: ReviewBlock.NO_REVIEWER_LEFT, reviewers: [], waiting_for_me: false, version: 3 } }))).toContain("every reviewer of this phase teaches the class");
    expect(trackerTip(cell({ narrative_status: NarrativeStatus.EDITOR_REVIEW, review: { phase: 1, phase_name: "Principal Sign-off", phases: 2, blocked: ReviewBlock.NO_SIGN_OFF, reviewers: [], waiting_for_me: false, version: 3 } }))).toBe("Principal Sign-off · Nobody set to sign off");
    expect(trackerTip(cell({ narrative_status: NarrativeStatus.APPROVED, delivery_state: ClassReportDeliveryState.SCHEDULED, send_on: "2026-12-31" }))).toBe("Sends on 31 Dec 2026");
    expect(trackerTip(empty)).toBe(ReportTrackerText.NOT_STARTED_TIP);
  });
});

describe("the columns, links, counts and filters of the tracker", () => {
  it("names the one report of the month: the monthly one by its month, a Mid Semester or Semester one by its semester", () => {
    expect(trackerColumns("2026-11", item(1, {})).map((column) => column.label)).toEqual(["Select", "Class", "Homeroom", "Monthly · November"]);
    expect(trackerColumns("2026-09", item(1, {}, mid)).at(-1)!.label).toBe("Mid Semester 1");
    expect(trackerColumns("2026-12", item(1, {}, { kind: NarrativeKind.SEMESTER, semester: SEMESTER })).at(-1)!.label).toBe("Semester 1");
    expect(trackerColumns("2026-06", null).at(-1)!.label).toBe("Monthly · June");
  });

  it("opens the narrative of the class for the report of the month", () => {
    const monthly = item(1, {});
    expect(trackerHref(monthly, "2026-11")).toBe(`/classes/reports/${monthly.class.id}?kind=MONTHLY&month=2026-11`);
    const period = item(1, {}, mid);
    expect(trackerHref(period, "2026-09")).toBe(`/classes/reports/${period.class.id}?kind=MID_SEMESTER&semester=${SEMESTER.id}&month=2026-09`);
  });

  it("counts the reports of the month, and those waiting for the person", () => {
    const waiting = { phase: 0, phase_name: null, phases: 1, blocked: null, reviewers: [], waiting_for_me: true, version: 3 };
    const items = [
      item(1, { narrative_status: NarrativeStatus.APPROVED, delivery_state: ClassReportDeliveryState.SENT }),
      item(2, { narrative_status: NarrativeStatus.EDITOR_REVIEW, review: waiting }, {}),
      item(3, { narrative_status: NarrativeStatus.REVISION_REQUESTED }),
      item(4, { narrative_status: NarrativeStatus.DRAFT }),
      item(5, {}),
    ];
    expect(trackerStats(items).map((stat) => [stat.label, stat.value, stat.change])).toEqual([
      ["Sent", "1", "of 5 classes this month"],
      ["Waiting for You", "1", "1 in Editor Review"],
      ["Writing", "2", "1 sent back for revision"],
      ["Not Started", "1", undefined],
    ]);
  });

  it("filters by grade, unit and the status of the monthly report", () => {
    const items = [item(1, { narrative_status: NarrativeStatus.DRAFT }), item(2, {}), item(7, { narrative_status: NarrativeStatus.DRAFT })];
    const all = { grade: ClassFilterValue.ALL, unit: ClassFilterValue.ALL, status: ClassFilterValue.ALL };
    expect(filterTracker(items, { ...all, status: TrackerState.WRITING }).map((row) => row.class.grade_name)).toEqual(["Grade 1", "Grade 7"]);
    expect(filterTracker(items, { ...all, unit: "Junior High" })).toHaveLength(1);
    expect(filterTracker(items, { ...all, grade: "Grade 2" })).toHaveLength(1);
  });

  it("filters to the narratives waiting for this reviewer, offered right after All Statuses", () => {
    const waits = (mine: boolean) => ({ phase: 0, phase_name: null, phases: 1, blocked: null, reviewers: [], waiting_for_me: mine, version: 1 });
    const items = [item(1, { narrative_status: NarrativeStatus.EDITOR_REVIEW, review: waits(true) }), item(2, { narrative_status: NarrativeStatus.EDITOR_REVIEW, review: waits(false) }), item(7, {})];
    const all = { grade: ClassFilterValue.ALL, unit: ClassFilterValue.ALL, status: ClassFilterValue.ALL };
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

describe("who has the Reports view", () => {
  const views = (permissions: string[]) => classesViews(permissions).map((view) => view.value);

  it.each([
    [[Permission.USE], [ClassesView.CLASSES]],
    [[Permission.USE, Permission.REPORT_READ, Permission.REPORT_WRITE], [ClassesView.CLASSES]],
    [[Permission.USE, Permission.STUDENTS_READ_ALL, Permission.ATTENDANCE_READ], [ClassesView.CLASSES]],
    [[Permission.USE, Permission.REPORT_MANAGE], [ClassesView.CLASSES, ClassesView.REPORTS]],
    [[Permission.USE, Permission.REPORT_APPROVE], [ClassesView.CLASSES, ClassesView.REPORTS]],
    [[Permission.USE, Permission.REPORT_READ, Permission.REPORT_REVIEW], [ClassesView.CLASSES, ClassesView.REPORTS]],
  ])("gives %o the views %o, so a single view shows no switch", (permissions, expected) => {
    expect(views(permissions)).toEqual(expected);
  });

  it("reads the view from the address", () => {
    expect(viewOfPath(Route.CLASSES)).toBe(ClassesView.CLASSES);
    expect(viewOfPath(Route.CLASSES_REPORTS)).toBe(ClassesView.REPORTS);
    expect(viewOfPath("/classes/7c1e0000-0000-4000-8000-000000000001")).toBe(ClassesView.CLASSES);
  });
});

describe("/classes/reports", () => {
  afterEach(() => {
    session.user = null;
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

  it("shows each class with one badge per report, each opening its narrative, and the counts above", async () => {
    const rows = [item(1, { narrative_status: NarrativeStatus.DRAFT, progress: { done: 5, total: 8 } }), item(2, { narrative_status: NarrativeStatus.APPROVED, delivery_state: ClassReportDeliveryState.SENT })];
    mockApi({ [classReportTrackerPath("2026-12")]: [ok({ month: "2026-12", items: rows })] });
    renderAs([Permission.USE, Permission.REPORT_MANAGE]);

    const table = await screen.findByRole("table", { name: ReportTrackerText.CAPTION });
    expect(within(table).getAllByRole("columnheader").map((header) => header.textContent?.trim())).toEqual(["Select All", "Class", "Homeroom", "Monthly · December"]);
    const writing = within(table).getByRole("link", { name: /Grade 1 Alpha, Monthly · December, Writing/ });
    expect(writing).toHaveAttribute("title", "5 of 8 subjects done");
    expect(writing).toHaveAttribute("href", `/classes/reports/${rows[0]!.class.id}?kind=MONTHLY&month=2026-12`);
    expect(within(table).getByRole("link", { name: /Grade 2 Alpha, Monthly · December, Sent/ })).toBeInTheDocument();
    expect(screen.getByText("of 2 classes this month")).toBeInTheDocument();
    expect(screen.queryByText("2 classes")).toBeNull();
    expect(screen.queryByText(/Each status opens the narrative/)).toBeNull();
  });

  it("ticks a class at the left to approve what waits in it, together after a confirmation, and marks one that was not", async () => {
    const waiting = { phase: 0, phase_name: null, phases: 1, blocked: null, reviewers: [], waiting_for_me: true, version: 4 };
    const first = [item(1, { narrative_status: NarrativeStatus.EDITOR_REVIEW, review: waiting }), item(2, { narrative_status: NarrativeStatus.EDITOR_REVIEW, review: { ...waiting, version: 6 } }), item(3, { narrative_status: NarrativeStatus.DRAFT })];
    const after = [item(1, { narrative_status: NarrativeStatus.APPROVED }), first[1]!, first[2]!];
    const fetch = mockApi({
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
    expect(screen.queryByText(/selected/)).toBeNull();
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
    expect(await screen.findByRole("link", { name: /Grade 1 Alpha, Monthly · December, Approved/ })).toBeInTheDocument();
    expect(screen.getAllByTitle("Every student needs a formal photo")).toHaveLength(1);
    expect(screen.getByRole("checkbox", { name: "Select Grade 1 Alpha" })).toBeDisabled();
    expect(screen.getByRole("checkbox", { name: "Select Grade 2 Alpha" })).not.toBeChecked();
  });

  it("offers no approving when nothing waits for the reviewer", async () => {
    mockApi({ [classReportTrackerPath("2026-12")]: [ok({ month: "2026-12", items: [item(1, { narrative_status: NarrativeStatus.DRAFT })] })] });
    renderAs([Permission.USE, Permission.REPORT_MANAGE]);
    await screen.findByRole("table", { name: ReportTrackerText.CAPTION });
    expect(screen.queryByRole("button", { name: ReportTrackerText.APPROVE_SELECTED })).toBeNull();
    expect(screen.getAllByRole("checkbox").every((box) => (box as HTMLInputElement).disabled)).toBe(true);
  });

  it("goes back a month and cannot go past this one", async () => {
    const fetch = mockApi({
      [classReportTrackerPath("2026-12")]: [ok({ month: "2026-12", items: [item(1, {})] })],
      [classReportTrackerPath("2026-11")]: [ok({ month: "2026-11", items: [item(1, { narrative_status: NarrativeStatus.APPROVED })] })],
    });
    renderAs([Permission.USE, Permission.REPORT_APPROVE]);
    await screen.findByRole("table", { name: ReportTrackerText.CAPTION });
    expect(screen.getByRole("button", { name: ReportTrackerText.NEXT_MONTH })).toBeDisabled();

    await userEvent.click(screen.getByRole("button", { name: ReportTrackerText.PREVIOUS_MONTH }));
    expect(await screen.findByRole("link", { name: /Monthly · November, Approved/ })).toBeInTheDocument();
    expect(fetch.mock.calls.map(([url]) => String(url))).toContain(classReportTrackerPath("2026-11"));
  });

  it("sends someone who reviews no report back to the classes", async () => {
    mockApi({});
    renderAs([Permission.USE, Permission.REPORT_READ, Permission.REPORT_WRITE]);
    await vi.waitFor(() => expect(goto).toHaveBeenCalledWith(Route.CLASSES, { replace: true }));
    expect(screen.queryByRole("table")).toBeNull();
  });
});
