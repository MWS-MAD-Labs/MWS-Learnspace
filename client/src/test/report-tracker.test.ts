import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ClassFilterValue } from "#lib/constants/academic.ts";
import { classReportTrackerPath } from "#lib/constants/api.ts";
import { NarrativeStatus } from "#lib/constants/class-narrative.ts";
import { ClassesView, ClassReportDeliveryState, ReportTrackerText, TrackerReport, TrackerState } from "#lib/constants/class-report.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { Route } from "#lib/constants/routes.ts";
import { classesViews, filterTracker, trackerColumns, trackerHref, trackerState, trackerStats, trackerTip, viewOfPath } from "#lib/utils/report-tracker.ts";
import type { ReportTrackerCell, ReportTrackerItem } from "#lib/validation/class-report.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";

const { goto } = vi.hoisted(() => ({ goto: vi.fn() }));
vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto }));

const { default: ReportsPage } = await import("../routes/(app)/classes/(overview)/reports/+page.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");

const SEMESTER = { id: "5e3a0000-0000-4000-8000-000000000001", name: "Semester 1" };
const empty: ReportTrackerCell = { narrative_status: null, delivery_state: null, send_on: null, progress: null, review: null };
const cell = (overrides: Partial<ReportTrackerCell>): ReportTrackerCell => ({ ...empty, ...overrides });
const item = (n: number, monthly: Partial<ReportTrackerCell>, extra: Partial<ReportTrackerItem> = {}): ReportTrackerItem => ({
  class: { id: `7c1e0000-0000-4000-8000-00000000000${n}`, name: `Grade ${n} Alpha`, grade_name: `Grade ${n}`, unit_name: n < 7 ? "Primary" : "Junior High" },
  homeroom: [{ person_id: `p${n}`, name: `Teacher ${n}` }],
  semester: SEMESTER,
  reports: { monthly: cell(monthly), mid_semester: empty, semester: empty },
  ...extra,
});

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
    const review = { phase: 1, phases: 2, reviewers: [{ id: "5b000000-0000-4000-8000-000000000001", name: "Dian Puspita" }], waiting_for_me: false };
    expect(trackerTip(cell({ narrative_status: NarrativeStatus.EDITOR_REVIEW, review }))).toBe("Phase 2 of 2 · Waiting for Dian Puspita");
    expect(trackerTip(cell({ narrative_status: NarrativeStatus.EDITOR_REVIEW, review: { ...review, waiting_for_me: true } }))).toBe("Phase 2 of 2 · Waiting for you");
    expect(trackerTip(cell({ narrative_status: NarrativeStatus.EDITOR_REVIEW, review: { phase: 0, phases: 1, reviewers: [], waiting_for_me: false } }))).toBe("Waiting for the editor");
    expect(trackerTip(cell({ narrative_status: NarrativeStatus.APPROVED, delivery_state: ClassReportDeliveryState.SCHEDULED, send_on: "2026-12-31" }))).toBe("Sends on 31 Dec 2026");
    expect(trackerTip(empty)).toBe(ReportTrackerText.NOT_STARTED_TIP);
  });
});

describe("the columns, links, counts and filters of the tracker", () => {
  it("names the month and the semester, and leaves the semester out when the month has none", () => {
    expect(trackerColumns("2026-12", SEMESTER).map((column) => column.label)).toEqual(["Class", "Homeroom", "Monthly · December", "Mid Semester 1", "Semester 1"]);
    expect(trackerColumns("2026-06", null).map((column) => column.label)).toEqual(["Class", "Homeroom", "Monthly · June"]);
  });

  it("opens the narrative of the class for that report", () => {
    const row = item(1, {});
    expect(trackerHref(row, TrackerReport.MONTHLY, "2026-12")).toBe(`/classes/reports/${row.class.id}?kind=MONTHLY&month=2026-12`);
    expect(trackerHref(row, TrackerReport.MID_SEMESTER, "2026-12")).toBe(`/classes/reports/${row.class.id}?kind=MID_SEMESTER&semester=${SEMESTER.id}&month=2026-12`);
    expect(trackerHref(row, TrackerReport.SEMESTER, "2026-12")).toBe(`/classes/reports/${row.class.id}?kind=SEMESTER&semester=${SEMESTER.id}&month=2026-12`);
  });

  it("counts the monthly reports, and every report waiting for the person", () => {
    const waiting = { phase: 0, phases: 1, reviewers: [], waiting_for_me: true };
    const items = [
      item(1, { narrative_status: NarrativeStatus.APPROVED, delivery_state: ClassReportDeliveryState.SENT }),
      item(2, { narrative_status: NarrativeStatus.EDITOR_REVIEW, review: waiting }, {}),
      item(3, { narrative_status: NarrativeStatus.REVISION_REQUESTED }),
      item(4, { narrative_status: NarrativeStatus.DRAFT }),
      item(5, {}),
    ];
    items[4]!.reports.mid_semester = cell({ narrative_status: NarrativeStatus.EDITOR_REVIEW, review: waiting });
    expect(trackerStats(items).map((stat) => [stat.label, stat.value, stat.change])).toEqual([
      ["Sent", "1", "of 5 classes this month"],
      ["Waiting for You", "2", "1 in Editor Review"],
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
});

describe("who has the Reports view", () => {
  const views = (permissions: string[]) => classesViews(permissions).map((view) => view.value);

  it.each([
    [[Permission.USE], [ClassesView.CLASSES]],
    [[Permission.USE, Permission.REPORT_READ, Permission.REPORT_WRITE], [ClassesView.CLASSES]],
    [[Permission.USE, Permission.STUDENTS_READ_ALL, Permission.ATTENDANCE_READ], [ClassesView.CLASSES]],
    [[Permission.USE, Permission.REPORT_MANAGE], [ClassesView.CLASSES, ClassesView.REPORTS]],
    [[Permission.USE, Permission.REPORT_APPROVE], [ClassesView.CLASSES, ClassesView.REPORTS]],
  ])("gives %o the views %o, so a single view shows no switch", (permissions, expected) => {
    expect(views(permissions)).toEqual(expected);
  });

  it.each([
    [[Permission.USE, Permission.REPORT_READ], false, [ClassesView.CLASSES]],
    [[Permission.USE, Permission.REPORT_READ], true, [ClassesView.CLASSES, ClassesView.APPROVALS]],
    [[Permission.USE, Permission.REPORT_MANAGE], true, [ClassesView.CLASSES, ClassesView.REPORTS, ClassesView.APPROVALS]],
  ])("gives To Approve to %o only when the server says they review narratives (%o)", (permissions, reviews, expected) => {
    expect(classesViews(permissions, reviews).map((view) => view.value)).toEqual(expected);
  });

  it("reads the view from the address", () => {
    expect(viewOfPath(Route.CLASSES)).toBe(ClassesView.CLASSES);
    expect(viewOfPath(Route.CLASSES_APPROVALS)).toBe(ClassesView.APPROVALS);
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
    expect(within(table).getAllByRole("columnheader").map((header) => header.textContent?.trim())).toEqual(["Class", "Homeroom", "Monthly · December", "Mid Semester 1", "Semester 1"]);
    const writing = within(table).getByRole("link", { name: /Grade 1 Alpha, Monthly · December, Writing/ });
    expect(writing).toHaveAttribute("title", "5 of 8 subjects done");
    expect(writing).toHaveAttribute("href", `/classes/reports/${rows[0]!.class.id}?kind=MONTHLY&month=2026-12`);
    expect(within(table).getByRole("link", { name: /Grade 2 Alpha, Monthly · December, Sent/ })).toBeInTheDocument();
    expect(screen.getByText("of 2 classes this month")).toBeInTheDocument();
    expect(screen.getByText("2 classes")).toBeInTheDocument();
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
    await vi.waitFor(() => expect(goto).toHaveBeenCalledWith(Route.CLASSES, { replaceState: true }));
    expect(screen.queryByRole("table")).toBeNull();
  });
});
