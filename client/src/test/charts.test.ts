import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import RateBars from "#lib/components/charts/RateBars.svelte";
import StatusBars from "#lib/components/charts/StatusBars.svelte";
import TrendChart from "#lib/components/charts/TrendChart.svelte";
import { AttendanceStatus } from "#lib/constants/attendance.ts";
import { ChartText } from "#lib/constants/copy.ts";
import { STACK_ORDER, type DailyComposition, type DailyRate } from "#lib/utils/recap-chart.ts";
import { WEEK_DAYS } from "./attendance-fixtures.ts";

// jsdom has no layout, so the chart is given a width to draw in.
const WIDTH = 480;
const original = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientWidth");

beforeEach(() => {
  Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, get: () => WIDTH });
});

afterEach(() => {
  if (original) Object.defineProperty(HTMLElement.prototype, "clientWidth", original);
});

const rate = (date: string, value: number | null, recorded = 10): DailyRate => ({ date, rate: value, recorded });
const lines = (container: HTMLElement) => container.querySelectorAll("polyline");
const dots = (container: HTMLElement) => container.querySelectorAll("circle");

describe("TrendChart", () => {
  it("draws one line through days that have a rate and has an accessible summary", () => {
    const { container } = render(TrendChart, { points: WEEK_DAYS.map((date, index) => rate(date, 60 + index * 10)) });

    expect(lines(container)).toHaveLength(1);
    expect(lines(container)[0]!.getAttribute("points")!.split(" ")).toHaveLength(5);
    expect(screen.getByRole("img")).toHaveAccessibleName(new RegExp(`${ChartText.LOWEST} 60%`));
  });

  it("breaks the line at a day with no rate instead of dropping it to zero", () => {
    const { container } = render(TrendChart, {
      points: [rate(WEEK_DAYS[0]!, 80), rate(WEEK_DAYS[1]!, 90), rate(WEEK_DAYS[2]!, null, 0), rate(WEEK_DAYS[3]!, 70), rate(WEEK_DAYS[4]!, 75)],
    });

    expect(lines(container)).toHaveLength(2);
  });

  it("marks a day that stands alone with a dot, because a line of one point is invisible", () => {
    const { container } = render(TrendChart, {
      points: [rate(WEEK_DAYS[0]!, 80), rate(WEEK_DAYS[1]!, null, 0), rate(WEEK_DAYS[2]!, 70), rate(WEEK_DAYS[3]!, null, 0), rate(WEEK_DAYS[4]!, null, 0)],
    });

    expect(lines(container)).toHaveLength(0);
    expect(dots(container)).toHaveLength(2);
  });

  it("puts a 100 percent day at the top of the plot and a zero day at the bottom", () => {
    const { container } = render(TrendChart, { points: [rate(WEEK_DAYS[0]!, 100), rate(WEEK_DAYS[1]!, 0)] });

    const [first, second] = lines(container)[0]!.getAttribute("points")!.split(" ").map((pair) => Number(pair.split(",")[1]));
    expect(first!).toBeLessThan(second!);
  });

  it("shows the date, rate, and students recorded while hovering a day", async () => {
    const { container } = render(TrendChart, { points: WEEK_DAYS.map((date) => rate(date, 75, 8)) });

    await userEvent.hover(container.querySelectorAll("rect.hit")[2]!);

    const tooltip = screen.getByRole("tooltip");
    expect(tooltip).toHaveTextContent(WEEK_DAYS[2]!);
    expect(tooltip).toHaveTextContent("75%");
    expect(tooltip).toHaveTextContent("8");
  });

  it("hides the tooltip again when the pointer leaves", async () => {
    const { container } = render(TrendChart, { points: WEEK_DAYS.map((date) => rate(date, 75)) });
    const hit = container.querySelectorAll("rect.hit")[1]!;

    await userEvent.hover(hit);
    await userEvent.unhover(hit);

    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  it("says nothing was recorded when no day has a rate", () => {
    render(TrendChart, { points: WEEK_DAYS.map((date) => rate(date, null, 0)) });

    expect(screen.getByRole("img")).toHaveAccessibleName(ChartText.NO_DATA);
  });
});

const day = (date: string, counts: Partial<Record<AttendanceStatus, number>>): DailyComposition => ({
  date,
  counts: { PRESENT: 0, LATE: 0, SICK: 0, EXCUSED_ABSENCE: 0, UNEXCUSED_ABSENCE: 0, ...counts },
});
const segments = (container: HTMLElement) => container.querySelectorAll(".segment");

describe("StatusBars", () => {
  it("draws one segment for each status a day has, and none for a status with zero", () => {
    const { container } = render(StatusBars, { days: [day(WEEK_DAYS[0]!, { PRESENT: 20, SICK: 2 }), day(WEEK_DAYS[1]!, { PRESENT: 22 }), day(WEEK_DAYS[2]!, {})] });

    expect(segments(container)).toHaveLength(3);
  });

  const TONES = ["success", "warning", "danger", "info", "primary"];
  const toneOf = (element: Element) => TONES.find((tone) => element.classList.contains(tone));
  // A rounded segment is a path that starts at its bottom left corner.
  const bottomOf = (element: Element) =>
    element.tagName === "path" ? Number(element.getAttribute("d")!.match(/^M[\d.]+,([\d.]+)/)![1]) : Number(element.getAttribute("y")) + Number(element.getAttribute("height"));

  it("stacks the statuses in the fixed order, the first on the baseline", () => {
    const { container } = render(StatusBars, { days: [day(WEEK_DAYS[0]!, { PRESENT: 10, SICK: 5, LATE: 5 })] });

    expect([...segments(container)].map(toneOf)).toEqual(["success", "warning", "danger"]);
    const [present, late, sick] = [...segments(container)];
    expect(bottomOf(present!)).toBeGreaterThan(bottomOf(late!));
    expect(bottomOf(late!)).toBeGreaterThan(bottomOf(sick!));
  });

  it("sits the first segment on the baseline and leaves a 2px gap of surface between segments", () => {
    const { container } = render(StatusBars, { days: [day(WEEK_DAYS[0]!, { PRESENT: 10, LATE: 10 })] });

    const [present, late] = [...segments(container)];
    const baseline = Number(container.querySelector("svg")!.getAttribute("height")) - 28;
    expect(bottomOf(present!)).toBe(baseline);
    // The next segment ends where the full present segment would have started; present starts 2px lower.
    expect(Number(present!.getAttribute("y")) - bottomOf(late!)).toBe(2);
  });

  it("makes a taller column for more students", () => {
    const { container } = render(StatusBars, { days: [day(WEEK_DAYS[0]!, { PRESENT: 10 }), day(WEEK_DAYS[1]!, { PRESENT: 5 })] });

    // A column of one segment is a rounded path; its top is where the first curve starts.
    const heightOf = (element: Element) => bottomOf(element) - Number(element.getAttribute("d")!.match(/Q[\d.]+,([\d.]+)/)![1]);
    const [tall, short] = [...segments(container)].map(heightOf);
    expect(tall!).toBeGreaterThan(short!);
    expect(tall! / short!).toBeCloseTo(2, 0);
  });

  it("caps the width of a column", () => {
    const { container } = render(StatusBars, { days: [day(WEEK_DAYS[0]!, { PRESENT: 5, LATE: 1 })] });

    expect(Number(container.querySelector("rect.segment")!.getAttribute("width"))).toBe(24);
  });

  it("has a legend with every status, in stack order", () => {
    render(StatusBars, { days: [day(WEEK_DAYS[0]!, { PRESENT: 5 })] });

    const names = screen.getAllByRole("listitem").map((item) => item.textContent?.trim());
    expect(names).toEqual(["Present", "Unexcused", "Late", "Excused", "Sick"]);
    expect(STACK_ORDER).toHaveLength(names.length);
  });

  it("lists the count of every status while hovering a day", async () => {
    const { container } = render(StatusBars, { days: [day(WEEK_DAYS[0]!, { PRESENT: 18, SICK: 2 })] });

    await userEvent.hover(container.querySelector("rect.hit")!);

    const tooltip = screen.getByRole("tooltip");
    expect(tooltip).toHaveTextContent("Present 18");
    expect(tooltip).toHaveTextContent("Sick 2");
    expect(tooltip).toHaveTextContent("Late 0");
  });
});

describe("RateBars", () => {
  const rows = [
    { id: "7c1e0000-0000-4000-8000-000000000001", name: "Class 1A", coverage: 40 },
    { id: "7c1e0000-0000-4000-8000-000000000002", name: "Class 2B", coverage: 92.5 },
  ];

  it("keeps the order it is given and prints each coverage at the tip", () => {
    render(RateBars, { rows });

    expect(screen.getAllByRole("listitem").map((item) => item.textContent?.replace(/\s+/g, " ").trim())).toEqual(["Class 1A 40%", "Class 2B 92.5%"]);
  });

  it("makes a bar as long as its coverage on one scale from 0 to 100", () => {
    const { container } = render(RateBars, { rows });

    expect([...container.querySelectorAll<HTMLElement>(".bar")].map((bar) => bar.style.width)).toEqual(["40%", "92.5%"]);
  });

  it("renders class names as plain text", () => {
    render(RateBars, { rows });

    expect(screen.queryByRole("link", { name: "Class 1A" })).toBeNull();
    expect(screen.getByText("Class 1A")).toBeInTheDocument();
  });
});
