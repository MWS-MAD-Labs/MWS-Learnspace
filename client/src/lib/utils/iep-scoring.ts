import { LIMITS } from "#lib/constants/limits.ts";
import { IepScoringText } from "#lib/constants/copy.ts";
import { IepBoardMode } from "#lib/constants/iep.ts";
import type { TableColumn } from "#lib/constants/ui.ts";
import type { IepScoreGroup } from "#lib/validation/iep.ts";

// The scores a person can give, from the lowest to the highest: one box for each.
export const SCORE_BUCKETS = Array.from({ length: LIMITS.IEP_SCORE_MAX - LIMITS.IEP_SCORE_MIN + 1 }, (_, index) => LIMITS.IEP_SCORE_MIN + index);

// The score of each goal as it is being written: a goal id to a score, or null when none.
export type ScoreDraft = Record<string, number | null>;

// Which goals are marked achieved as it is being written: only a score of 4 or more can be.
export type AchievedDraft = Record<string, boolean>;
export const canMark = (score: number | null | undefined) => score !== null && score !== undefined && score >= LIMITS.IEP_ACHIEVED_SCORE_MIN;
export const marksOf = (groups: readonly IepScoreGroup[]): AchievedDraft => Object.fromEntries(groups.flatMap((group) => group.items.map((item) => [item.goal_id, item.achieved])));
export const isMarked = (draft: ScoreDraft, marks: AchievedDraft, goalId: string) => !!marks[goalId] && canMark(draft[goalId]);
export const withMark = (marks: AchievedDraft, goalId: string, value: boolean): AchievedDraft => ({ ...marks, [goalId]: value });

// The mark of the box of everyone: on when every student who can be marked is, off when one is not.
const markable = (group: IepScoreGroup, draft: ScoreDraft) => group.items.filter((item) => !item.locked && canMark(draft[item.goal_id]));
export const everyoneMarked = (group: IepScoreGroup, draft: ScoreDraft, marks: AchievedDraft) => {
  const held = markable(group, draft);
  return held.length > 0 && held.every((item) => marks[item.goal_id]);
};
export const canMarkEveryone = (group: IepScoreGroup, draft: ScoreDraft) => markable(group, draft).length > 0;
export const withEveryoneMark = (group: IepScoreGroup, draft: ScoreDraft, marks: AchievedDraft, value: boolean): AchievedDraft => {
  const next = { ...marks };
  for (const item of markable(group, draft)) next[item.goal_id] = value;
  return next;
};

// A goal not scored yet starts with the score of the week before, to keep or raise; it is only saved when the person saves.
export const draftOf = (groups: readonly IepScoreGroup[]): ScoreDraft =>
  Object.fromEntries(groups.flatMap((group) => group.items.map((item) => [item.goal_id, item.score ?? (item.locked ? null : item.previous_score)])));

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

// What is sent: the goals whose score or mark is new or changed.
export function changedScores(groups: readonly IepScoreGroup[], draft: ScoreDraft, marks: AchievedDraft): { goal_id: string; score: number; achieved: boolean }[] {
  return groups.flatMap((group) =>
    group.items
      .filter((item) => !item.locked && draft[item.goal_id] !== null && draft[item.goal_id] !== undefined && (draft[item.goal_id] !== item.score || isMarked(draft, marks, item.goal_id) !== item.achieved))
      .map((item) => ({ goal_id: item.goal_id, score: draft[item.goal_id]!, achieved: isMarked(draft, marks, item.goal_id) })),
  );
}

// The score of a whole goal, for the one box of everyone: the score all its students share, none when nobody has one, or mixed when they differ.
export const MIXED = "MIXED";
export const NO_SCORE = "";
export function everyoneScore(group: IepScoreGroup, draft: ScoreDraft): string {
  // When every student was already scored and sent, the scores they were sent with are read.
  const open = (group.items.some((item) => !item.locked) ? group.items.filter((item) => !item.locked) : group.items).map((item) => draft[item.goal_id]);
  const first = open[0];
  if (open.length === 0 || first === undefined) return NO_SCORE;
  if (!open.every((score) => score === first)) return MIXED;
  return first === null ? NO_SCORE : String(first);
}

// The same score for every student of the goal who can still be scored; none clears them.
export function withEveryone(group: IepScoreGroup, draft: ScoreDraft, score: number | null): ScoreDraft {
  const next = { ...draft };
  // A student whose score of last week is higher than the one chosen keeps the score they have.
  for (const item of group.items) if (!item.locked && (score === null || score >= floorOf(item))) next[item.goal_id] = score;
  return next;
}

// A score does not fall below the one of the last week sent: the lowest a student can be given, and for a whole goal the lowest of those who can still be scored.
export const floorOf = (item: { previous_score: number | null }) => item.previous_score ?? LIMITS.IEP_SCORE_MIN;
export const everyoneFloor = (group: IepScoreGroup) => Math.min(LIMITS.IEP_SCORE_MAX, ...group.items.filter((item) => !item.locked).map(floorOf));
// The students of a goal whose score of last week is higher than the lowest one, so choosing a low score for everyone leaves them as they are.
export const everyoneKept = (group: IepScoreGroup) => group.items.filter((item) => !item.locked && floorOf(item) > everyoneFloor(group)).length;
// The students whose score in the draft is lower than the one of last week: it cannot be saved.
export const belowFloor = (groups: readonly IepScoreGroup[], draft: ScoreDraft): string[] =>
  groups.flatMap((group) => group.items.filter((item) => !item.locked && draft[item.goal_id] != null && draft[item.goal_id]! < floorOf(item)).map((item) => item.student.full_name));
const scoresFrom = (floor: number, held: number | null | undefined) => SCORE_BUCKETS.filter((score) => score >= floor || score === held).map((score) => ({ value: String(score), label: String(score) }));

export const everyoneOptions = (mixed: boolean, floor: number = LIMITS.IEP_SCORE_MIN) => [
  { value: NO_SCORE, label: IepScoringText.NO_SCORE },
  ...(mixed ? [{ value: MIXED, label: IepScoringText.MIXED }] : []),
  ...scoresFrom(floor, null),
];

export const hasOpenScores = (group: IepScoreGroup) => group.items.some((item) => !item.locked);

export const SCORE_COLUMNS: TableColumn[] = [
  { key: "number", label: IepScoringText.COL_NO },
  { key: "goal", label: IepScoringText.COL_GOAL },
  { key: "score", label: IepScoringText.SCORE },
  { key: "achieved", label: IepScoringText.COL_ACHIEVED },
];

// A row of the table: a goal, or in the mode per group one student of it right below.
export type ScoreRow = { key: string; group: IepScoreGroup; number: number; item: IepScoreGroup["items"][number] | null };
export const scoreRows = (groups: readonly IepScoreGroup[], mode: IepBoardMode): ScoreRow[] =>
  groups.flatMap((group, index) => [
    { key: group.key, group, number: index + 1, item: null },
    ...(mode === IepBoardMode.GROUPS ? group.items.map((item) => ({ key: `${group.key}:${item.goal_id}`, group, number: index + 1, item })) : []),
  ]);

// The score of one student, or none.
export const withStudentScore = (draft: ScoreDraft, goalId: string, score: number | null): ScoreDraft => ({ ...draft, [goalId]: score });
// The scores offered to one student: from the lowest allowed up, and the score already written when it is below that.
export const scoreOptions = (floor: number = LIMITS.IEP_SCORE_MIN, held: number | null = null) => [{ value: NO_SCORE, label: IepScoringText.NO_SCORE }, ...scoresFrom(floor, held)];
