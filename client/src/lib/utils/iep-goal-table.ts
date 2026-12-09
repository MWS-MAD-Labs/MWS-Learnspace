import { IepGoalListText, IepNoteText, IepPlanBoardText, IepText } from "#lib/constants/copy.ts";
import { IepGoalReviewStatus, IepGoalStatus, IepNoteField } from "#lib/constants/iep.ts";
import type { TableColumn } from "#lib/constants/ui.ts";
import type { ActionMenuItem } from "#lib/components/ui/ActionsMenu.svelte";
import type { IepDesignState } from "#lib/stores/iep-design.svelte.ts";
import type { IepGoal } from "#lib/validation/iep.ts";

export const GOAL_TABLE_COLUMNS: TableColumn[] = [
  { key: "number", label: IepGoalListText.COLUMN_NUMBER },
  { key: "goal", label: IepGoalListText.COLUMN_GOAL },
  { key: "status", label: IepGoalListText.COLUMN_STATUS },
  { key: "review", label: IepGoalListText.COLUMN_REVIEW },
  { key: "baseline", label: IepGoalListText.COLUMN_BASELINE },
  { key: "version", label: IepGoalListText.COLUMN_VERSION },
  { key: "owners", label: IepGoalListText.COLUMN_OWNERS },
  { key: "strategy", label: IepGoalListText.COLUMN_STRATEGY },
  { key: "actions", label: "" },
];

// What can still be done to a goal from the table: a note, reopening an achieved goal, and its history. Changing the words is for the group.
export const goalMenuItems = (goal: IepGoal, canManage: boolean, plan: IepDesignState): ActionMenuItem[] => [
  ...(canManage && goal.review_status === IepGoalReviewStatus.PENDING_REVIEW
    ? [{ label: IepGoalListText.APPROVE, action: () => plan.approveGoal(goal) }, { label: IepGoalListText.REVISION, action: () => plan.openRevision(goal) }]
    : []),
  ...(canManage ? [{ label: IepNoteText.ADD, action: () => plan.openNote(goal.id) }] : []),
  ...(canManage && goal.status !== IepGoalStatus.ACTIVE ? [{ label: IepText.REOPEN, action: () => plan.openReopen(goal) }] : []),
  ...(goal.history.length > 0 ? [{ label: IepText.HISTORY, action: () => plan.openHistory(goal) }] : []),
];

export const ownersList = (owners: readonly { person_id: string; name: string }[]) => [{ items: owners.map((owner) => ({ label: owner.name })) }];

export const NOTE_FIELD_LABEL: Record<IepNoteField, IepPlanBoardText> = {
  [IepNoteField.GOAL]: IepPlanBoardText.REVISION_GOAL,
  [IepNoteField.STRATEGY]: IepPlanBoardText.REVISION_STRATEGY,
  [IepNoteField.BOTH]: IepPlanBoardText.REVISION_BOTH,
};
