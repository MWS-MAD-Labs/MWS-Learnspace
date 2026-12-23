import { describe, expect, it, vi } from "vitest";
import { IepGoalListText, IepText } from "#lib/constants/copy.ts";
import { IepGoalReviewStatus, IepGoalStatus } from "#lib/constants/iep.ts";
import type { IepDesignState } from "#lib/stores/iep-design.svelte.ts";
import { GOAL_TABLE_COLUMNS, goalMenuItems } from "#lib/utils/iep-goal-table.ts";
import { iepGoal } from "./iep-fixtures.ts";

const labels = (reviewStatus: IepGoalReviewStatus, canManage: boolean) => goalMenuItems(iepGoal({ review_status: reviewStatus }), canManage, {} as IepDesignState).map((item) => item.label);

describe("the review of a goal in the plan", () => {
  it("offers Approve and Request Revision to the coordinator for a goal waiting for review only", () => {
    expect(labels(IepGoalReviewStatus.PENDING_REVIEW, true)).toEqual(expect.arrayContaining([IepGoalListText.APPROVE, IepGoalListText.REVISION]));
    expect(labels(IepGoalReviewStatus.APPROVED, true)).not.toContain(IepGoalListText.APPROVE);
    expect(labels(IepGoalReviewStatus.DRAFT, true)).not.toContain(IepGoalListText.REVISION);
  });

  it("offers Reopen to the coordinator for an achieved goal, and neither a note nor new words: both belong to the Plan IEP", () => {
    const menu = (over: Parameters<typeof iepGoal>[0], canManage: boolean) => goalMenuItems(iepGoal(over), canManage, {} as IepDesignState).map((item) => item.label);
    expect(menu({ status: IepGoalStatus.ACHIEVED }, true)).toEqual([IepText.REOPEN]);
    expect(menu({ status: IepGoalStatus.ACHIEVED }, false)).toEqual([]);
    expect(menu({ status: IepGoalStatus.ACTIVE, review_status: IepGoalReviewStatus.APPROVED }, true)).toEqual([]);
  });

  it("offers a teacher no review action, whatever the goal", () => {
    for (const status of Object.values(IepGoalReviewStatus)) expect(labels(status, false)).not.toContain(IepGoalListText.APPROVE);
  });

  it("calls the approval of the menu on the state", () => {
    const state = { approveGoal: vi.fn(), openRevision: vi.fn() } as unknown as IepDesignState;
    const goal = iepGoal({ review_status: IepGoalReviewStatus.PENDING_REVIEW });
    const [approve, revise] = goalMenuItems(goal, true, state);
    approve!.action();
    revise!.action();
    expect(state.approveGoal).toHaveBeenCalledWith(goal);
    expect(state.openRevision).toHaveBeenCalledWith(goal);
  });

  it("shows the number in the Plan IEP, the review and the baseline as columns of their own, one value each", () => {
    expect(GOAL_TABLE_COLUMNS.map((column) => column.key)).toEqual(expect.arrayContaining(["short", "review", "baseline"]));
  });
});
