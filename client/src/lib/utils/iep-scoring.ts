import { LIMITS } from "#lib/constants/limits.ts";
import type { IepScoreGroup } from "#lib/validation/iep.ts";

// The scores a person can give, from the lowest to the highest: one box for each.
export const SCORE_BUCKETS = Array.from({ length: LIMITS.IEP_SCORE_MAX - LIMITS.IEP_SCORE_MIN + 1 }, (_, index) => LIMITS.IEP_SCORE_MIN + index);

// The score of each goal as it is being written: a goal id to a score, or null when none.
export type ScoreDraft = Record<string, number | null>;

export const draftOf = (groups: readonly IepScoreGroup[]): ScoreDraft => Object.fromEntries(groups.flatMap((group) => group.items.map((item) => [item.goal_id, item.score])));

// The students of a group in the box of a score. A score once submitted stays where it is, so it is not offered.
export const studentsIn = (group: IepScoreGroup, draft: ScoreDraft, score: number) => group.items.filter((item) => draft[item.goal_id] === score).map((item) => item.goal_id);
export const offeredIn = (group: IepScoreGroup) => group.items.filter((item) => !item.locked).map((item) => ({ value: item.goal_id, label: item.student.full_name }));

// Puts the picked students in the box: they leave the box they were in, and those taken out of this box have no score.
export function withBucket(group: IepScoreGroup, draft: ScoreDraft, score: number, picked: readonly string[]): ScoreDraft {
  const next = { ...draft };
  for (const item of group.items) {
    if (item.locked) continue;
    if (picked.includes(item.goal_id)) next[item.goal_id] = score;
    else if (next[item.goal_id] === score) next[item.goal_id] = null;
  }
  return next;
}

// What is sent: the goals whose score is new or changed.
export function changedScores(groups: readonly IepScoreGroup[], draft: ScoreDraft): { goal_id: string; score: number }[] {
  return groups.flatMap((group) => group.items.filter((item) => !item.locked && draft[item.goal_id] !== null && draft[item.goal_id] !== item.score).map((item) => ({ goal_id: item.goal_id, score: draft[item.goal_id]! })));
}
