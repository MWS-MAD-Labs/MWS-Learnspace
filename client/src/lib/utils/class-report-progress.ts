import { ReportProgressText, SCALE_LEVEL_NAMES } from "#lib/constants/class-report.ts";
import type { ClassProgress, ReportProgressMonth, ReportProgressSubject } from "#lib/validation/class-report.ts";
import { monthLabel } from "./class-report.ts";

// The colours the subjects take in turn, from the tokens of the brand.
export const SUBJECT_COLORS = ["var(--color-primary)", "var(--color-info)", "var(--color-success)", "var(--color-warning)", "var(--color-danger)", "var(--color-text)", "var(--color-text-muted)"];

export const monthOptions = (progress: ClassProgress) => progress.months.map((row) => ({ value: row.month, label: monthLabel(row.month) }));

export const monthRow = (progress: ClassProgress, month: string | null): ReportProgressMonth | null => progress.months.find((row) => row.month === month) ?? null;

// How the students of a subject divide among the three levels, as shares that add to 100 for a bar; none when no student is marked.
export function levelShares(subject: ReportProgressSubject): number[] {
  const total = subject.levels.reduce((sum, value) => sum + value, 0);
  return total === 0 ? [0, 0, 0] : subject.levels.map((value) => (value * 100) / total);
}

// The lines under a bar: a level and how many students stand at it, one to a line.
export const levelLines = (subject: ReportProgressSubject) => subject.levels.map((count, index) => ({ name: SCALE_LEVEL_NAMES[subject.scale][index]!, count, text: `${SCALE_LEVEL_NAMES[subject.scale][index]}: ${count} ${ReportProgressText.STUDENT_UNIT}` }));

export type TrendSeries = { subjectId: string; name: string; points: { month: string; average: number }[] };

// The mean level of each subject over the months it has one; a subject with no level marked in any month is left out.
export function trendSeries(progress: ClassProgress): TrendSeries[] {
  const ids = new Map<string, string>();
  for (const month of progress.months) for (const subject of month.subjects) ids.set(subject.subject_id, subject.name);
  return [...ids.entries()]
    .map(([subjectId, name]) => ({
      subjectId,
      name,
      points: progress.months.flatMap((month) => {
        const average = month.subjects.find((row) => row.subject_id === subjectId)?.average ?? null;
        return average === null ? [] : [{ month: month.month, average }];
      }),
    }))
    .filter((series) => series.points.length > 0)
    .sort((a, b) => a.name.localeCompare(b.name));
}

export const monthsOfSeries = (series: readonly TrendSeries[]) => [...new Set(series.flatMap((row) => row.points.map((point) => point.month)))].sort();
