import type { IepReportSnapshot, IepReportSnapshotEntry, IepReportWeekNotes } from "../model/iep-report-model";
import { splitPoints } from "./iep-points";

// What the printed sheet of a report is made of, from the snapshot of the report: the goals with their latest week and the weeks before,
// grouped under their long term goal, the notes of each week, and the photos. The same reading as the sheet on screen.

export type SheetGoal = { goal: IepReportSnapshot["goals"][number]; number: number; latest: IepReportSnapshotEntry; earlier: IepReportSnapshotEntry[] };
export type SheetGroup = { long: NonNullable<IepReportSnapshot["goals"][number]["long_goal"]> | null; sections: SheetGoal[] };

export function sheetGoals(snapshot: IepReportSnapshot): SheetGoal[] {
  return snapshot.goals.flatMap((goal, index) => {
    const entries = snapshot.entries.filter((entry) => entry.goal_id === goal.goal_id).sort((a, b) => b.week_starting.localeCompare(a.week_starting));
    const [latest, ...earlier] = entries;
    return latest ? [{ goal, number: goal.goal_number ?? index + 1, latest, earlier }] : [];
  });
}

export function sheetGroups(sections: SheetGoal[]): SheetGroup[] {
  if (!sections.some((section) => section.goal.long_goal)) return sections.length > 0 ? [{ long: null, sections }] : [];
  const longs = new Map<string, SheetGroup>();
  const loose: SheetGoal[] = [];
  for (const section of sections) {
    const long = section.goal.long_goal;
    if (!long) loose.push(section);
    else longs.set(long.id, { long, sections: [...(longs.get(long.id)?.sections ?? []), section] });
  }
  const ordered = [...longs.values()].sort((a, b) => Number(a.long!.number) - Number(b.long!.number));
  return loose.length > 0 ? [...ordered, { long: null, sections: loose }] : ordered;
}

// The notes of each week of the days of the report, the newest first.
export function sheetWeekNotes(snapshot: IepReportSnapshot): IepReportWeekNotes[] {
  const inPeriod = (week: string) => week >= snapshot.period_start && week <= snapshot.period_end;
  if (snapshot.week_notes && snapshot.week_notes.length > 0) return snapshot.week_notes.filter((note) => inPeriod(note.week_starting)).sort((a, b) => b.week_starting.localeCompare(a.week_starting));
  const byWeek = new Map<string, IepReportWeekNotes>();
  for (const entry of [...snapshot.entries].sort((a, b) => a.week_starting.localeCompare(b.week_starting))) {
    if (byWeek.has(entry.week_starting)) continue;
    byWeek.set(entry.week_starting, {
      week_starting: entry.week_starting,
      strengths: entry.strengths ?? "",
      challenges: entry.support_needs ?? "",
      special_note: null,
      home_school_points: splitPoints(entry.home_school_connection ?? ""),
    });
  }
  return [...byWeek.values()].filter((notes) => notes.strengths !== "" || notes.challenges !== "" || notes.home_school_points.length > 0).sort((a, b) => b.week_starting.localeCompare(a.week_starting));
}

export const sheetPhotos = (snapshot: IepReportSnapshot): { week_starting: string; attachment_id: string; name: string }[] =>
  [...sheetWeekNotes(snapshot)].reverse().flatMap((week) => (week.photos ?? []).map((photo) => ({ week_starting: week.week_starting, ...photo })));

// Weeks (or anything with the week it belongs to) in the order they were lived, grouped by the month the week starts in: the first month first.
export function groupWeeksByMonth<T extends { week_starting: string }>(items: readonly T[]): { month: string; items: T[] }[] {
  const months = new Map<string, T[]>();
  for (const item of [...items].sort((a, b) => a.week_starting.localeCompare(b.week_starting))) {
    const month = item.week_starting.slice(0, 7);
    months.set(month, [...(months.get(month) ?? []), item]);
  }
  return [...months.entries()].map(([month, entries]) => ({ month, items: entries }));
}

// The score of a goal in a month: the one of the last week it was written in that month, or none when it was not written then.
export function sheetMonthScore(snapshot: IepReportSnapshot, goalId: string, month: string): number | null {
  const entries = snapshot.entries.filter((entry) => entry.goal_id === goalId && entry.week_starting.startsWith(month)).sort((a, b) => a.week_starting.localeCompare(b.week_starting));
  return entries.at(-1)?.score ?? null;
}
