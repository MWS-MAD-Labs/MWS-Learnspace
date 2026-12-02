import type { ReportFillSkip } from "../constants/class-report-fill";
import type { ReportFillResponse } from "../model/class-report-fill-model";

// What a fill did, counted as it goes: what was put in, and why the rest was left.
export class FillTally {
  filled = 0;
  private readonly left = new Map<ReportFillSkip, number>();

  skip(reason: ReportFillSkip) {
    this.left.set(reason, (this.left.get(reason) ?? 0) + 1);
  }

  add(other: { filled: number; skipped: ReportFillSkip[] }) {
    this.filled += other.filled;
    for (const reason of other.skipped) this.skip(reason);
  }

  result(): ReportFillResponse {
    return { filled: this.filled, skipped: [...this.left].map(([reason, count]) => ({ reason, count })) };
  }
}

export const groupBy = <T>(items: readonly T[], key: (item: T) => string): Map<string, T[]> => {
  const groups = new Map<string, T[]>();
  for (const item of items) groups.set(key(item), [...(groups.get(key(item)) ?? []), item]);
  return groups;
};
