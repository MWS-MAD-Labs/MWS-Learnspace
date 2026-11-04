import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CountBars from "#lib/components/charts/CountBars.svelte";
import StackedBars from "#lib/components/charts/StackedBars.svelte";
import { ApiPath, attendanceOverviewPath } from "#lib/constants/api.ts";
import { ChartText, ObservationChartText, ObservationSummaryText } from "#lib/constants/copy.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { STATUS_LEGEND, WORKLOAD_LEGEND, countSummary, rowTotal, stackedSummary, statusRow, weekPoints, workloadRows } from "#lib/utils/observation-chart.ts";
import { mockApi, ok, validAcademicYear } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";
import { observationSummary, summaryTeacher } from "./observation-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto: vi.fn() }));

const { default: HomePage } = await import("../routes/(app)/+page.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");
const { holidays } = await import("#lib/stores/holidays.svelte.ts");

// jsdom has no layout, so the charts are given a width to draw in.
const WIDTH = 480;
const original = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientWidth");
beforeEach(() => Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, get: () => WIDTH }));
afterEach(() => {
  if (original) Object.defineProperty(HTMLElement.prototype, "clientWidth", original);
  vi.unstubAllGlobals();
});

describe("observation chart data", () => {
  it("splits all observations by status in one bar, in a fixed order", () => {
    const row = statusRow(observationSummary());

    expect(row.segments.map((segment) => [segment.label, segment.value])).toEqual([
      [ObservationSummaryText.WAITING, 3],
      [ObservationSummaryText.IN_PROGRESS, 2],
      [ObservationSummaryText.COMPLETED, 5],
      [ObservationSummaryText.CANCELLED, 1],
    ]);
    expect(rowTotal(row)).toBe(11);
  });

  it("shows each teacher as open on time, late and done, so a late one is never counted twice", () => {
    const [row] = workloadRows([summaryTeacher({ pending: 2, in_progress: 3, overdue: 2, completed: 4 })]);

    expect(row!.segments.map((segment) => [segment.key, segment.value])).toEqual([["open", 3], ["overdue", 2], ["completed", 4]]);
    expect(rowTotal(row!)).toBe(2 + 3 + 4);
  });

  it("never lets open on time go below zero", () => {
    const [row] = workloadRows([summaryTeacher({ pending: 0, in_progress: 0, overdue: 1, completed: 0 })]);

    expect(row!.segments[0]!.value).toBe(0);
  });

  it("labels the weeks by their Monday, oldest first", () => {
    const points = weekPoints(observationSummary().completed_per_week);

    expect(points).toHaveLength(8);
    expect(points[0]).toEqual({ key: "2026-09-14", label: "14 Sept", value: 0 });
    expect(points.at(-1)!.key).toBe("2026-11-02");
  });

  it("says in words what the picture shows, or that there is nothing", () => {
    expect(stackedSummary("Status", [statusRow(observationSummary())])).toContain("Waiting 3");
    expect(stackedSummary("Status", [statusRow(observationSummary({ by_status: { PENDING: 0, IN_PROGRESS: 0, COMPLETED: 0, CANCELLED: 0 } }))])).toBe(`Status. ${ObservationChartText.NO_DATA}`);
    expect(countSummary("Week", weekPoints(observationSummary().completed_per_week))).toContain(`5 ${ObservationChartText.IN_TOTAL}, ${ObservationChartText.BUSIEST} 2 ${ObservationChartText.WEEK_OF} 5 Oct`);
    expect(countSummary("Week", weekPoints(observationSummary().completed_per_week).map((point) => ({ ...point, value: 0 })))).toBe(`Week. ${ObservationChartText.NO_DATA}`);
  });
});

describe("StackedBars", () => {
  const rows = () => workloadRows([summaryTeacher({ pending: 2, in_progress: 1, overdue: 1, completed: 4 }), summaryTeacher({ person_id: "t-2", name: "Budi Se", pending: 1, in_progress: 0, overdue: 0, completed: 0 })]);

  it("draws a bar per row split into only the segments that have a value, and names the picture", () => {
    const { container } = render(StackedBars, { title: "Workload", rows: rows(), legend: WORKLOAD_LEGEND });

    expect(container.querySelectorAll("rect.segment")).toHaveLength(3 + 1);
    expect(screen.getByRole("img")).toHaveAccessibleName(/Sari Se: Open 2, Overdue 1, Completed 4/);
    expect(within(screen.getByRole("list", { name: ChartText.LEGEND })).getAllByRole("listitem").map((item) => item.textContent?.trim())).toEqual([ObservationChartText.OPEN_ON_TIME, ObservationSummaryText.OVERDUE, ObservationSummaryText.COMPLETED]);
  });

  it("makes a longer total a longer bar", () => {
    const { container } = render(StackedBars, { title: "Workload", rows: rows(), legend: WORKLOAD_LEGEND });
    const widthOf = (row: number) => [...container.querySelectorAll("rect.segment")].filter((segment) => Number(segment.getAttribute("y")) < 8 + (row + 1) * 28 && Number(segment.getAttribute("y")) >= 8 + row * 28).reduce((sum, segment) => sum + Number(segment.getAttribute("width")), 0);

    // The longest total (7) fills seven eighths of the plot, the shortest (1) one eighth. The plot is 480 - 61 - 16 wide.
    expect(widthOf(0)).toBeGreaterThan(340);
    expect(widthOf(0)).toBeLessThan(360);
    expect(widthOf(1)).toBeGreaterThan(48);
    expect(widthOf(1)).toBeLessThan(52);
  });

  it("shows the counts of a row while hovering it", async () => {
    const { container } = render(StackedBars, { title: "Workload", rows: rows(), legend: WORKLOAD_LEGEND });

    await userEvent.hover(container.querySelector("rect.hit")!);

    const tip = await screen.findByRole("tooltip");
    expect(within(tip).getByText("Sari Se")).toBeInTheDocument();
    expect(within(tip).getByText(ObservationSummaryText.COMPLETED).nextElementSibling).toHaveTextContent("4");
  });

  it("draws one bar for the status of everything", () => {
    const { container } = render(StackedBars, { title: ObservationSummaryText.STATUS_CHART, rows: [statusRow(observationSummary())], legend: STATUS_LEGEND });

    expect(container.querySelectorAll("rect.segment")).toHaveLength(4);
  });
});

describe("CountBars", () => {
  it("draws a column for each week that has a count, none for an empty week, and names the picture", () => {
    const { container } = render(CountBars, { title: "Per week", valueLabel: "Completed", points: weekPoints(observationSummary().completed_per_week) });

    expect(container.querySelectorAll("path.bar")).toHaveLength(4);
    expect(screen.getByRole("img")).toHaveAccessibleName(new RegExp(`5 ${ObservationChartText.IN_TOTAL}`));
  });

  it("makes the busiest week the tallest", () => {
    const { container } = render(CountBars, { title: "Per week", valueLabel: "Completed", points: weekPoints(observationSummary().completed_per_week) });
    const tops = [...container.querySelectorAll("path.bar")].map((bar) => Number(/V(-?[\d.]+) Q/.exec(bar.getAttribute("d")!)?.[1]));

    // Weeks with 1, 2, 1, 1 completions: the second drawn is the tallest, so its top is the smallest.
    expect(Math.min(...tops)).toBe(tops[1]);
  });

  it("shows the week and the count while hovering", async () => {
    const { container } = render(CountBars, { title: "Per week", valueLabel: "Completed", points: weekPoints(observationSummary().completed_per_week) });

    await userEvent.hover(container.querySelectorAll("rect.hit")[3]!);

    const tip = await screen.findByRole("tooltip");
    expect(within(tip).getByText("5 Oct")).toBeInTheDocument();
    expect(within(tip).getByText("Completed").nextElementSibling).toHaveTextContent("2");
  });
});

describe("the charts on the home page", () => {
  const TODAY = "2026-11-02";
  const routes = (extra: Parameters<typeof mockApi>[0] = {}) => ({
    [ApiPath.ACADEMIC_YEARS]: [ok([validAcademicYear()])],
    [ApiPath.CLASSES]: [ok([])],
    [ApiPath.MY_TEACHING_ASSIGNMENTS]: [ok([])],
    [ApiPath.MY_SUPPORT_STUDENTS]: [ok([])],
    [attendanceOverviewPath(TODAY, TODAY)]: [ok({ from: TODAY, to: TODAY, school_days: 1, classes: [], summary: { student_count: 0, totals: {}, attendance_rate: null }, scope: { classes: 0, students: 0, homeroom_teachers: null, se_teachers: null }, daily: [] })],
    ...extra,
  });
  const renderAs = (permissions: string[]) => {
    session.user = validMe({ permissions });
    holidays.set([]);
    return render(HomePage);
  };

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(`${TODAY}T03:00:00Z`));
  });
  afterEach(() => {
    session.user = null;
    holidays.reset();
    vi.useRealTimers();
  });

  it("shows a coordinator the three charts and still the numbers", async () => {
    mockApi(routes({ [ApiPath.OBSERVATION_SUMMARY]: [ok(observationSummary())] }));
    renderAs([Permission.USE, Permission.OBSERVATION_READ, Permission.OBSERVATION_MANAGE]);

    const region = await screen.findByRole("region", { name: ObservationSummaryText.TITLE });
    await within(region).findByRole("heading", { name: ObservationSummaryText.STATUS_CHART });
    for (const title of [ObservationSummaryText.STATUS_CHART, ObservationSummaryText.WEEK_CHART, ObservationSummaryText.WORKLOAD_CHART]) {
      expect(within(region).getByRole("heading", { name: title })).toBeInTheDocument();
      expect(within(region).getByRole("img", { name: new RegExp(`^${title}`) })).toBeInTheDocument();
    }
    expect(within(region).getByRole("table", { name: ObservationSummaryText.TEACHERS_CAPTION })).toBeInTheDocument();
  });

  it("leaves out the workload chart when no teacher carries anything", async () => {
    mockApi(routes({ [ApiPath.OBSERVATION_SUMMARY]: [ok(observationSummary({ teachers: [] }))] }));
    renderAs([Permission.USE, Permission.OBSERVATION_READ, Permission.OBSERVATION_MANAGE]);

    const region = await screen.findByRole("region", { name: ObservationSummaryText.TITLE });
    await within(region).findByRole("heading", { name: ObservationSummaryText.STATUS_CHART });
    expect(within(region).queryByRole("heading", { name: ObservationSummaryText.WORKLOAD_CHART })).toBeNull();
  });

  it("shows no chart for a unit with nothing yet", async () => {
    const none = { PENDING: 0, IN_PROGRESS: 0, COMPLETED: 0, CANCELLED: 0 };
    mockApi(routes({ [ApiPath.OBSERVATION_SUMMARY]: [ok(observationSummary({ by_status: none, students_without_assignment: 0, overdue: 0, due_this_week: 0, teachers: [] }))] }));
    renderAs([Permission.USE, Permission.OBSERVATION_READ, Permission.OBSERVATION_MANAGE]);

    expect(await screen.findByText(ObservationSummaryText.EMPTY)).toBeInTheDocument();
    expect(screen.queryByRole("img", { name: new RegExp(`^${ObservationSummaryText.STATUS_CHART}`) })).toBeNull();
  });
});
