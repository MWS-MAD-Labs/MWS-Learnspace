import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { iepWeekGoalsPath } from "#lib/constants/api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { IepWeekGoalsText } from "#lib/constants/copy.ts";
import { IepGoalReviewStatus, IepGoalStatus, IepWeekGoalSource } from "#lib/constants/iep.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import IepWeekGoalsCard from "#lib/components/iep/IepWeekGoals.svelte";
import { iepPlanIepRoute } from "#lib/constants/routes.ts";
import { IepWeekGoalsState } from "#lib/stores/iep-week-goals.svelte.ts";
import { allGoalsAchieved, canPickGoals, canSavePick, pendingText, pickHold, weekGoalGroups } from "#lib/utils/iep-week-goals.ts";
import type { IepWeekGoalItem, IepWeekGoals } from "#lib/validation/iep-week-goals.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { IEP_STUDENT_ID, PLAN_ID } from "./iep-fixtures.ts";

const WEEK = "2026-11-09";
const item = (n: number, over: Partial<IepWeekGoalItem> = {}): IepWeekGoalItem => ({
  id: `00000000-0000-4000-8000-00000000000${n}`,
  number: n,
  source: null,
  status: IepGoalStatus.ACTIVE,
  review_status: IepGoalReviewStatus.APPROVED,
  lifecycle_version: 1,
  goal_points: [`Goal ${n}`],
  strategy_points: ["Cards"],
  baseline_score: null,
  baseline_response: null,
  short_goal: null,
  long_goal: null,
  ...over,
});
const week = (over: Partial<IepWeekGoals> = {}): IepWeekGoals => ({ plan_id: PLAN_ID, week_starting: WEEK, state: "DRAFT", no_school: false, can_write: true, goals: [item(1, { source: IepWeekGoalSource.CARRIED })], available: [item(2), item(3)], pending_review: 0, previous_week_to_send: null, ...over });

afterEach(() => vi.unstubAllGlobals());

describe("picking the goals of a week", () => {
  it("is open to the teacher while the week is not sent, the week before was sent, and there is school", () => {
    expect(canPickGoals(week())).toBe(true);
    expect(canPickGoals(week({ can_write: false }))).toBe(false);
    expect(canPickGoals(week({ state: "SUBMITTED" }))).toBe(false);
    expect(canPickGoals(week({ no_school: true }))).toBe(false);
    expect(canPickGoals(week({ previous_week_to_send: "2026-11-02" }))).toBe(false);
    expect(canPickGoals(null)).toBe(false);
  });

  it("says why it is closed in one line, and nothing to a reader or on a holiday", () => {
    expect(pickHold(week({ state: "SUBMITTED" }))).toBe(IepWeekGoalsText.SUBMITTED);
    expect(pickHold(week({ previous_week_to_send: "2026-11-02" }))).toBe(IepWeekGoalsText.PREVIOUS_UNSENT);
    expect(pickHold(week({ can_write: false, state: "SUBMITTED" }))).toBeNull();
    expect(pickHold(week({ no_school: true }))).toBeNull();
    expect(pickHold(week())).toBeNull();
  });

  it("keeps Save off with nothing ticked and past the most goals a week holds", () => {
    expect(canSavePick(week(), new Set())).toBe(false);
    expect(canSavePick(week(), new Set(["a"]))).toBe(true);
    const full = week({ goals: Array.from({ length: LIMITS.IEP_WEEK_GOALS_MAX }, (_, index) => item(index + 1)) });
    expect(canSavePick(full, new Set(["a"]))).toBe(false);
  });

  it("tells a plan whose goals are all achieved, and counts the goals waiting for review", () => {
    expect(allGoalsAchieved(week({ goals: [], available: [] }), 3)).toBe(true);
    expect(allGoalsAchieved(week({ goals: [], available: [] }), 0)).toBe(false);
    expect(allGoalsAchieved(week({ goals: [], available: [], pending_review: 1 }), 3)).toBe(false);
    expect(pendingText(1)).toBe("1 goal is waiting for review");
    expect(pendingText(2)).toBe("2 goals are waiting for review");
  });
});

describe("the state of the goals of a week", () => {
  const path = iepWeekGoalsPath(PLAN_ID, WEEK);

  it("reads the week, ticks and unticks goals, and picks them", async () => {
    const after = week({ goals: [item(1, { source: IepWeekGoalSource.CARRIED }), item(2, { source: IepWeekGoalSource.PICKED })], available: [item(3)] });
    const fetchMock = mockApi({ [path]: [ok(week()), { status: 200, body: { data: after } }] });
    const picked = vi.fn();
    const state = new IepWeekGoalsState(PLAN_ID, WEEK, picked);
    await state.load();
    expect(state.status).toBe(LoadStatus.OK);
    expect(state.canSave).toBe(false);

    state.toggle(item(2).id, true);
    expect(state.canSave).toBe(true);
    state.toggle(item(2).id, false);
    expect(state.canSave).toBe(false);

    state.toggle(item(2).id, true);
    await state.save();
    const calls = fetchMock.mock.calls as unknown as [unknown, RequestInit | undefined][];
    const post = calls.find((call) => call[1]?.method === "POST")!;
    expect(JSON.parse(String(post[1]!.body))).toEqual({ goal_ids: [item(2).id] });
    expect(state.week?.goals.map((goal) => goal.id)).toEqual([item(1).id, item(2).id]);
    expect(state.ticked.size).toBe(0);
    expect(picked).toHaveBeenCalledOnce();
  });

  it("shows the reason the server gives when the week cannot take the goals, and reads the week again", async () => {
    mockApi({ [path]: [ok(week()), { status: 409, body: { errors: "The week was sent" } }, ok(week({ state: "SUBMITTED" }))] });
    const state = new IepWeekGoalsState(PLAN_ID, WEEK);
    await state.load();
    state.toggle(item(2).id, true);
    await state.save();
    expect(state.refusal).toBe("The week was sent");
    expect(state.week?.state).toBe("SUBMITTED");
  });
});

const LONG = (n: number) => ({ id: `10000000-0000-4000-8000-00000000000${n}`, number: String(n), area: n === 1 ? "Area Membaca" : "", statement: `Long goal ${n}` });
const short = (n: number, long: number, number: string, over: Partial<IepWeekGoalItem> = {}) => item(n, { short_goal: { id: `20000000-0000-4000-8000-00000000000${n}`, number }, long_goal: LONG(long), ...over });

describe("the goals of a week under the long term goals of the Plan IEP", () => {
  const grouped = week({ goals: [short(4, 2, "2.1", { source: IepWeekGoalSource.PICKED }), short(1, 1, "1.10", { source: IepWeekGoalSource.CARRIED })], available: [item(5), short(2, 1, "1.2"), short(3, 1, "1.1")] });

  it("puts each under its long term goal in the order of the document, held or not, and those without one last", () => {
    expect(weekGoalGroups(grouped).map((group) => [group.label, group.rows.map((row) => [row.goal.short_goal?.number ?? null, row.held])])).toEqual([
      ["Long Term Goal 1 · Area Membaca", [["1.1", false], ["1.2", false], ["1.10", true]]],
      ["Long Term Goal 2", [["2.1", true]]],
      [IepWeekGoalsText.OTHER_GOALS, [[null, false]]],
    ]);
  });

  const show = async (data: IepWeekGoals) => {
    mockApi({ [iepWeekGoalsPath(PLAN_ID, WEEK)]: [ok(data)] });
    const state = new IepWeekGoalsState(PLAN_ID, WEEK);
    await state.load();
    render(IepWeekGoalsCard, { state, planGoalCount: 3, planIepHref: iepPlanIepRoute(IEP_STUDENT_ID) });
    return state;
  };

  it("names each goal by its number, keeps the held ones ticked, and lets the others be ticked", async () => {
    const state = await show(grouped);
    const first = within(screen.getByRole("region", { name: "Long Term Goal 1 · Area Membaca" }));
    expect(first.getByText("Goal 1.1")).toBeInTheDocument();
    expect(first.getByText("Long goal 1")).toBeInTheDocument();
    expect(first.getByRole("checkbox", { name: "1.10. Goal 1" })).toBeChecked();
    expect(first.getByRole("checkbox", { name: "1.10. Goal 1" })).toBeDisabled();
    expect(first.getByText(IepWeekGoalsText.CARRIED)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: IepWeekGoalsText.PICK })).toBeDisabled();

    await userEvent.click(first.getByRole("checkbox", { name: "1.2. Goal 2" }));
    expect([...state.ticked]).toEqual([item(2).id]);
    expect(screen.getByRole("button", { name: IepWeekGoalsText.PICK })).toBeEnabled();
  });

  it("leads to the Plan IEP once every goal is achieved, for the one who writes it only", async () => {
    await show(week({ goals: [], available: [] }));
    expect(screen.getByRole("link", { name: IepWeekGoalsText.OPEN_PLAN_IEP })).toHaveAttribute("href", iepPlanIepRoute(IEP_STUDENT_ID));
  });
});
