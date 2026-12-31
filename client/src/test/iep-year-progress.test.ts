import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { iepPlanReadPath, iepStudentPath, iepStudentPlansPath, iepStudentProgressPath } from "#lib/constants/api.ts";
import { IepGoalListText, IepProgressText, IepText } from "#lib/constants/copy.ts";
import { IepGoalStatus, IepPlanStatus, IepProgressStatus } from "#lib/constants/iep.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { defaultProgressSemester, goalsIn, progressMonthOptions, progressRows, progressTiles, weeksOfGoals } from "#lib/utils/iep-progress.ts";
import type { IepStudentProgress } from "#lib/validation/iep.ts";
import Chart from "#lib/components/iep/IepGoalChart.svelte";
import { mockApi, ok } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";
import { IEP_STUDENT_ID, PLAN_ID, iepDesign, iepGoal } from "./iep-fixtures.ts";

vi.mock("$app/navigation", () => ({ goto: vi.fn(), afterNavigate: () => undefined }));
vi.mock("$app/state", () => ({ page: { params: { id: "5d2c0000-0000-4000-8000-000000000001" }, url: new URL("http://app.test/iep") } }));
const { default: ProgressPage } = await import("./harness/IepStudentHarness.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");

const ONE = "105a8e53-7a0d-4903-8baa-3938425fab7f";
const TWO = "e64a7294-ea8a-4912-9691-7ad864f1e96a";
type Goal = IepStudentProgress["goals"][number];
const id = (number: number) => `c4d10000-0000-4000-8000-${String(number).padStart(12, "0")}`;
// `short` is the number in the Plan IEP; `picked` adds weeks without a score yet.
const goal = (number: number, short: string | null, points: [string, number][], picked: string[] = [], over: Partial<Goal> = {}): Goal => ({
  chain_id: id(number), goal_id: id(number), number, short_number: short, semester_id: short ? ONE : null, goal_text: `Goal words ${number}`, status: IepGoalStatus.ACTIVE,
  weeks: [...points.map(([week]) => week), ...picked].sort(), points: points.map(([week_starting, score]) => ({ week_starting, score })), ...over,
});
const week = (week_starting: string, semester_id: string, submitted = true, asked = true) => ({ week_starting, month: week_starting.slice(0, 7), semester_id, asked, submitted });
const data = (over: Partial<IepStudentProgress> = {}): IepStudentProgress => ({
  goals: [
    goal(1, "1.1", [["2026-07-13", 2], ["2026-08-10", 5]], [], { status: IepGoalStatus.ACHIEVED }),
    goal(2, "1.10", [["2026-07-13", 1]], ["2026-12-07"]),
    goal(3, "1.2", []),
    goal(4, null, [["2027-01-11", 4]]),
  ],
  semesters: [
    { id: ONE, name: "Semester 1", start_date: "2026-07-01", end_date: "2026-12-19" },
    { id: TWO, name: "Semester 2", start_date: "2027-01-04", end_date: "2027-06-19" },
  ],
  weeks: [week("2026-07-06", ONE, false, false), week("2026-07-13", ONE), week("2026-08-10", ONE), week("2026-12-07", ONE, false), week("2027-01-11", TWO)],
  ...over,
});
const semester = (semesterId: string, month: string | null = null) => ({ semesterId, month });
const rowsOf = (from: IepStudentProgress, range: ReturnType<typeof semester>) => progressRows(goalsIn(from, range));

describe("the goals of a semester or a month", () => {
  it("has every goal of the Plan IEP of the semester in its order, with where each stands", () => {
    expect(rowsOf(data(), semester(ONE)).map((row) => [row.shortNumber, row.status, row.weeksPicked, row.lastScore])).toEqual([
      ["1.1", IepProgressStatus.ACHIEVED, 2, 5],
      ["1.2", IepProgressStatus.NOT_PICKED, 0, null],
      ["1.10", IepProgressStatus.IN_PROGRESS, 2, 1],
    ]);
  });

  it("has in a month only the goals picked in it, with the weeks and the score of that month", () => {
    expect(rowsOf(data(), semester(ONE, "2026-12")).map((row) => [row.number, row.weeksPicked, row.lastScore])).toEqual([[2, 1, null]]);
    expect(rowsOf(data(), semester(ONE, "2026-07")).map((row) => [row.number, row.weeksPicked, row.lastScore])).toEqual([[1, 1, 2], [2, 1, 1]]);
  });

  it("puts a goal written without a Plan IEP in the semester it was picked in, or in any until it is", () => {
    expect(rowsOf(data(), semester(TWO)).map((row) => row.number)).toEqual([4]);
    const waiting = data({ goals: [goal(5, null, [])] });
    for (const at of [ONE, TWO]) expect(rowsOf(waiting, semester(at)).map((row) => row.status)).toEqual([IepProgressStatus.NOT_PICKED]);
    expect(rowsOf(waiting, semester(ONE, "2026-07"))).toEqual([]);
  });

  it("tells a goal reopened a moment ago as in progress", () => {
    expect(progressRows(goalsIn(data(), semester(ONE)), [{ id: id(1), status: IepGoalStatus.ACTIVE }])[0]!.status).toBe(IepProgressStatus.IN_PROGRESS);
  });

  it("counts the weeks asked for, and leaves Not Picked Yet out of a month", () => {
    const tiles = (range: ReturnType<typeof semester>, from = data()) => progressTiles(from, range, rowsOf(from, range)).map((tile) => [tile.label, tile.value]);
    expect(tiles(semester(ONE))).toEqual([["Weeks Submitted", "2 of 3"], ["Achieved", "1"], ["In Progress", "1"], ["Not Picked Yet", "1"]]);
    expect(tiles(semester(ONE, "2026-12"))).toEqual([["Weeks Submitted", "0 of 1"], ["Achieved", "0"], ["In Progress", "1"]]);
    expect(tiles(semester(ONE), data({ weeks: [week("2026-07-06", ONE, false, false)] }))[0]).toEqual(["Weeks Submitted", "-"]);
  });

  it("offers the months of the semester that have begun, oldest first", () => {
    expect(progressMonthOptions(data(), ONE).map((option) => option.label)).toEqual([IepProgressText.ALL_MONTHS, "July 2026", "August 2026", "December 2026"]);
  });

  it("opens on the semester of today when it has goals, else on the last that has some", () => {
    expect(defaultProgressSemester(data(), "2026-09-01")!.id).toBe(ONE);
    expect(defaultProgressSemester(data(), "2027-02-01")!.id).toBe(TWO);
    expect(defaultProgressSemester(data(), "2026-12-25")!.id).toBe(TWO);
    const early = data({ goals: data().goals.slice(0, 3) });
    expect(defaultProgressSemester(early, "2027-01-11")!.id).toBe(ONE);
    expect(defaultProgressSemester(data({ goals: [] }), "2027-01-11")!.id).toBe(TWO);
    expect(defaultProgressSemester(data({ goals: [], semesters: [], weeks: [] }), "2027-01-11")).toBeNull();
  });
});

describe("the chart of the goals", () => {
  it("draws a line for each goal and a point for each score, named by the number in the Plan IEP", () => {
    const { container } = render(Chart, { goals: data().goals, label: "Scores" });

    expect(container.querySelectorAll("polyline")).toHaveLength(4);
    expect(container.querySelectorAll("circle")).toHaveLength(4);
    expect(screen.getByRole("img", { name: "Scores" })).toBeInTheDocument();
    expect(screen.getAllByLabelText("Goal 1.1")).toHaveLength(2);
    expect(screen.getByLabelText("Goal 4")).toBeInTheDocument();
    expect(weeksOfGoals(data().goals)).toEqual(["2026-07-13", "2026-08-10", "2027-01-11"]);
  });
});

describe("/iep/students/[id], the Progress of a student", () => {
  const READER = [Permission.USE, Permission.IEP_READ];
  const open = async (year: IepStudentProgress, design = iepDesign({ plan_status: IepPlanStatus.READY, can_write: false, goals: [] })) => {
    session.user = validMe({ permissions: READER });
    const fetch = mockApi({ [iepStudentPlansPath(IEP_STUDENT_ID)]: Array(4).fill(ok({ items: [] })), [iepStudentPath(IEP_STUDENT_ID)]: [ok(design)], [iepPlanReadPath(PLAN_ID)]: [ok(design)], [iepStudentProgressPath(IEP_STUDENT_ID)]: [ok(year)] });
    const view = render(ProgressPage);
    await screen.findByRole("region", { name: IepProgressText.TITLE });
    return { fetch, ...view };
  };
  const pick = async (label: string, option: RegExp) => {
    await userEvent.click(screen.getByRole("button", { name: new RegExp(`^${label}`) }));
    await userEvent.click(screen.getByRole("option", { name: option }));
  };
  const table = () => screen.getByRole("table");
  const cells = () => within(table()).getAllByRole("row").slice(1).map((row) => within(row).getAllByRole("cell").map((cell) => cell.textContent?.trim()));

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-09T03:00:00Z"));
  });
  afterEach(() => {
    session.user = null;
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("opens on the semester of today with its goals, and narrows to a month", async () => {
    const { container } = await open(data());
    expect(screen.getByRole("heading", { name: "Goals of Semester 1" })).toBeInTheDocument();
    expect(cells()).toEqual([["1.1", "Goal words 1", "Achieved", "2", "5 of 5"], ["1.2", "Goal words 3", "Not Picked Yet", "0", "-"], ["1.10", "Goal words 2", "In Progress", "2", "1 of 5"]]);
    expect(container.querySelectorAll("circle")).toHaveLength(3);

    await pick(IepProgressText.MONTH, /December 2026/);
    expect(screen.getByRole("heading", { name: "Goals Picked in December 2026" })).toBeInTheDocument();
    expect(cells()).toEqual([["1.10", "Goal words 2", "In Progress", "1", "-"]]);
    expect(container.querySelector("circle")).toBeNull();
    expect(screen.getByText("Scores and the chart appear once a week is submitted in December 2026.")).toBeInTheDocument();
  });

  it("goes back to all the months of a semester when another one is chosen", async () => {
    await open(data());
    await pick(IepProgressText.MONTH, /August 2026/);
    await pick(IepProgressText.SEMESTER, /Semester 2/);

    expect(screen.getByRole("heading", { name: "Goals of Semester 2" })).toBeInTheDocument();
    expect(cells()).toEqual([["Goal 4", "Goal words 4", "In Progress", "1", "4 of 5"]]);
  });

  it("says when a semester has no goal yet, and when a month had none picked", async () => {
    await open(data({ goals: [] }));
    expect(screen.getByText("No goal yet in Semester 1")).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();
    await pick(IepProgressText.MONTH, /August 2026/);
    expect(screen.getByText("No goal was picked in August 2026")).toBeInTheDocument();
  });

  it("draws only the goals that are chosen, at first the last six, and brings one back", async () => {
    const many = data({ goals: Array.from({ length: 8 }, (_, index) => goal(index + 1, `1.${index + 1}`, [["2026-07-13", 2], ["2026-08-10", 3]])) });
    const { container } = await open(many);
    const lines = () => container.querySelectorAll("polyline").length;
    expect(lines()).toBe(6);
    await userEvent.click(screen.getByRole("button", { name: IepProgressText.SHOW_ALL }));
    expect(lines()).toBe(8);
    await userEvent.click(screen.getByRole("button", { name: "Goal 1.2" }));
    expect(lines()).toBe(7);
    expect(screen.getByRole("button", { name: "Goal 1.2" })).toHaveAttribute("aria-pressed", "false");
    await userEvent.click(screen.getByRole("button", { name: "Goal 1.2" }));
    expect(lines()).toBe(8);
  });

  it.each([[true, true], [false, false]])("lets only the coordinator reopen an achieved goal (coordinator: %s)", async (can_manage, offered) => {
    await open(data(), iepDesign({ plan_status: IepPlanStatus.READY, can_write: false, can_manage, goals: [iepGoal({ id: id(1), status: IepGoalStatus.ACHIEVED })] }));
    const menu = screen.queryByRole("button", { name: new RegExp(IepGoalListText.ROW_ACTIONS) });
    expect(menu !== null).toBe(offered);
    if (!menu) return;
    await userEvent.click(menu);
    await userEvent.click(screen.getByRole("menuitem", { name: IepText.REOPEN }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
});
