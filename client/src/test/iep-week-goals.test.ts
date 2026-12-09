import { afterEach, describe, expect, it, vi } from "vitest";
import { iepWeekGoalsPath } from "#lib/constants/api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { IepWeekGoalsText } from "#lib/constants/copy.ts";
import { IepGoalReviewStatus, IepGoalStatus, IepWeekGoalSource } from "#lib/constants/iep.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { IepWeekGoalsState } from "#lib/stores/iep-week-goals.svelte.ts";
import { allGoalsAchieved, canPickGoals, canSavePick, pendingText, pickHold } from "#lib/utils/iep-week-goals.ts";
import type { IepWeekGoalItem, IepWeekGoals } from "#lib/validation/iep-week-goals.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { PLAN_ID } from "./iep-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));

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
