import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { ALL_RANGE, filterPoints, monthsOfGoals, weeksOfGoals } from "#lib/utils/iep-progress.ts";
import type { IepStudentProgress } from "#lib/validation/iep.ts";
import Chart from "#lib/components/iep/IepGoalChart.svelte";
import Year from "#lib/components/iep/IepYearProgress.svelte";

const goal = (number: number, points: [string, number][], status: "ACTIVE" | "ACHIEVED" = "ACTIVE") => ({ chain_id: `c4d10000-0000-4000-8000-00000000000${number}`, number, goal_text: `Goal words ${number}`, status, points: points.map(([week_starting, score]) => ({ week_starting, score })) });
const data: IepStudentProgress = {
  goals: [goal(1, [["2026-07-13", 2], ["2026-08-10", 3], ["2027-01-11", 4]]), goal(2, [["2026-07-20", 1], ["2026-09-14", 5]], "ACHIEVED")],
  semesters: [
    { id: "105a8e53-7a0d-4903-8baa-3938425fab7f", name: "Semester 1", start_date: "2026-07-01", end_date: "2026-12-19" },
    { id: "e64a7294-ea8a-4912-9691-7ad864f1e96a", name: "Semester 2", start_date: "2027-01-04", end_date: "2027-06-19" },
  ],
  summary: { active_goals: 1, achieved_goals: 1, weeks_submitted: 5, weeks_expected: 5, reports_awaiting_review: 0 },
};

describe("the goals over the school year", () => {
  it("keeps only the weeks of a semester or a month, and leaves out a goal with none left", () => {
    expect(filterPoints(data.goals, data.semesters, ALL_RANGE)).toHaveLength(2);
    const first = filterPoints(data.goals, data.semesters, { kind: "semester", id: data.semesters[0]!.id });
    expect(first.map((item) => item.points.length)).toEqual([2, 2]);
    const month = filterPoints(data.goals, data.semesters, { kind: "month", month: "2026-09" });
    expect(month.map((item) => item.number)).toEqual([2]);
    expect(filterPoints(data.goals, data.semesters, { kind: "semester", id: data.semesters[1]!.id }).map((item) => item.number)).toEqual([1]);
  });

  it("lists the months and the weeks the goals were written in, oldest first", () => {
    expect(monthsOfGoals(data.goals)).toEqual(["2026-07", "2026-08", "2026-09", "2027-01"]);
    expect(weeksOfGoals(data.goals)).toEqual(["2026-07-13", "2026-07-20", "2026-08-10", "2026-09-14", "2027-01-11"]);
  });
});

describe("the chart of the goals", () => {
  it("draws a line for each goal and a point for each score, told in words", () => {
    const { container } = render(Chart, { goals: data.goals, label: "Scores" });

    expect(container.querySelectorAll("polyline")).toHaveLength(2);
    expect(container.querySelectorAll("circle")).toHaveLength(5);
    expect(screen.getByRole("img", { name: "Scores" })).toBeInTheDocument();
    // A point says only which goal it is; the dates and the scores are told under the chart.
    expect(screen.getAllByLabelText("Goal 2")).toHaveLength(2);
    expect(container.querySelector("circle title")?.textContent).toBe("Goal 1");
  });
});

describe("the choice of the stretch of the year", () => {
  const progress = { data, status: "OK" } as never;

  it("shows all of the year first and narrows to a semester when it is chosen", async () => {
    const { container } = render(Year, { progress });
    expect(container.querySelectorAll("circle")).toHaveLength(5);

    await userEvent.click(screen.getByRole("radio", { name: "Semester 2" }));

    expect(container.querySelectorAll("circle")).toHaveLength(1);
    expect(screen.getByText("Goal words 1")).toBeInTheDocument();
    expect(screen.queryByText("Goal words 2")).toBeNull();
  });

  it("draws only the goals that are chosen, and brings one back when it is chosen again", async () => {
    const { container } = render(Year, { progress });

    await userEvent.click(screen.getByRole("button", { name: "Goal 2" }));
    expect(container.querySelectorAll("polyline")).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Goal 2" })).toHaveAttribute("aria-pressed", "false");

    await userEvent.click(screen.getByRole("button", { name: "Goal 2" }));
    expect(container.querySelectorAll("polyline")).toHaveLength(2);
  });

  it("tells under the chart when each goal was written, and brings the goals a page at a time", async () => {
    const many = { ...data, goals: Array.from({ length: 8 }, (_, index) => goal(index + 1, [["2026-07-13", 2], ["2026-08-10", 3]])) };
    render(Year, { progress: { data: many, status: "OK" } as never });

    await userEvent.click(screen.getByRole("button", { name: "Show All" }));

    expect(screen.getAllByText("Written: July 2026 to August 2026, 2 weeks")).toHaveLength(6);
    await userEvent.click(screen.getByRole("button", { name: "Show More Goals (2)" }));
    expect(screen.getAllByText("Written: July 2026 to August 2026, 2 weeks")).toHaveLength(8);
    expect(screen.queryByRole("button", { name: /Show More Goals/ })).toBeNull();
  });
});
