import { ReportProgressText, SCALE_LEVEL_NAMES } from "#lib/constants/class-report.ts";
import type { ClassProgress, ReportProgressMonth } from "#lib/validation/class-report.ts";
import { monthLabel } from "./class-report.ts";

// The colours the subjects take in turn, from the tokens of the brand.
export const SUBJECT_COLORS = ["var(--color-primary)", "var(--color-info)", "var(--color-success)", "var(--color-warning)", "var(--color-danger)", "var(--color-text)", "var(--color-text-muted)"];

export const monthOptions = (progress: ClassProgress) => progress.months.map((row) => ({ value: row.month, label: monthLabel(row.month) }));

export const monthRow = (progress: ClassProgress, month: string | null): ReportProgressMonth | null => progress.months.find((row) => row.month === month) ?? null;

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

// One row of the distribution card: a subject, the share of the students of the month at each level and not marked, and how many stand at the top.
export type DistributionRow = { subjectId: string; name: string; shares: [number, number, number]; notMarked: number; top: string; aria: string };

const percent = (count: number, total: number) => (total === 0 ? 0 : (count * 100) / total);

export function distributionRows(month: ReportProgressMonth): DistributionRow[] {
  return month.subjects.map((subject) => {
    const names = SCALE_LEVEL_NAMES[subject.scale];
    const marked = subject.levels.reduce((sum, value) => sum + value, 0);
    const total = Math.max(month.students, marked);
    const notMarked = total - marked;
    return {
      subjectId: subject.subject_id,
      name: subject.name,
      shares: subject.levels.map((count) => percent(count, total)) as [number, number, number],
      notMarked,
      top: `${subject.levels[2]} ${names[2].toLowerCase()}`,
      aria: `${subject.name}: ${subject.levels.map((count, index) => `${count} ${names[index]!.toLowerCase()}`).join(", ")}, ${notMarked} ${ReportProgressText.NOT_MARKED.toLowerCase()}`,
    };
  });
}

// The names of the legend: those of the scale when every subject is marked on the same one, else first, second and third level.
export function distributionLegend(month: ReportProgressMonth): string[] {
  const scales = new Set(month.subjects.map((subject) => subject.scale));
  const levels = scales.size === 1 ? [...SCALE_LEVEL_NAMES[[...scales][0]!]] : [ReportProgressText.LEVEL_FIRST, ReportProgressText.LEVEL_SECOND, ReportProgressText.LEVEL_THIRD];
  return [...levels, ReportProgressText.NOT_MARKED];
}
