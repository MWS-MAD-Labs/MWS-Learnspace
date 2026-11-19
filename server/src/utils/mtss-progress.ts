import { MtssCriterion, MtssDirection, MtssSignal } from "../generated/prisma/client";

// A check-in that was done, as the criteria look at it. Skipped ones are left out: they neither count nor break a run.
export type DoneCheckIn = { date: string; value: number | null; signal: MtssSignal | null };

const meets = (direction: MtssDirection | null, value: number | null, target: number | null) => {
  if (value === null || target === null || direction === null) return false;
  return direction === MtssDirection.HIGHER_IS_BETTER ? value >= target : value <= target;
};

// The run of check-ins at the end of the list that all pass.
const trailingRun = (checkIns: readonly DoneCheckIn[], passes: (checkIn: DoneCheckIn) => boolean) => {
  let count = 0;
  for (let index = checkIns.length - 1; index >= 0 && passes(checkIns[index]!); index -= 1) count += 1;
  return count;
};

const DAYS_HELD = 14;
const MS_PER_DAY = 86_400_000;

// Whether the check-ins so far meet the criterion of a goal. They are in the order of their dates.
export function criterionMet(
  criterion: MtssCriterion,
  direction: MtssDirection | null,
  target: number | null,
  checkIns: readonly DoneCheckIn[],
): boolean {
  const atTarget = (checkIn: DoneCheckIn) => meets(direction, checkIn.value, target);
  const consistent = (checkIn: DoneCheckIn) => checkIn.signal === MtssSignal.CONSISTENT;
  switch (criterion) {
    case MtssCriterion.TARGET_ONCE:
      return checkIns.some(atTarget);
    case MtssCriterion.TARGET_TWICE_IN_ROW:
      return trailingRun(checkIns, atTarget) >= 2;
    case MtssCriterion.TARGET_THREE_IN_ROW:
      return trailingRun(checkIns, atTarget) >= 3;
    case MtssCriterion.TARGET_HELD_TWO_WEEKS: {
      const run = trailingRun(checkIns, atTarget);
      if (run < 2) return false;
      const first = checkIns[checkIns.length - run]!;
      const last = checkIns[checkIns.length - 1]!;
      return (Date.parse(`${last.date}T00:00:00Z`) - Date.parse(`${first.date}T00:00:00Z`)) / MS_PER_DAY >= DAYS_HELD;
    }
    case MtssCriterion.CONSISTENT_TWICE_IN_ROW:
      return trailingRun(checkIns, consistent) >= 2;
    case MtssCriterion.CONSISTENT_THREE_IN_ROW:
      return trailingRun(checkIns, consistent) >= 3;
  }
}
