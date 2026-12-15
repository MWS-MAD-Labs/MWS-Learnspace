import { ReportProgressText } from "#lib/constants/class-report.ts";
import type { ClassProgress, ReportProgressMonth } from "#lib/validation/class-report.ts";
import { monthLabel } from "./class-report.ts";
import { levelNamesOf } from "./scale-levels.ts";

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

// The tone of a level in the bars: the lowest, the ones between, and the top of the scale.
export enum LevelTone {
  LOW = "low",
  MID = "mid",
  TOP = "top",
}

const toneOf = (index: number, count: number) => (index === count - 1 ? LevelTone.TOP : index === 0 ? LevelTone.LOW : LevelTone.MID);

// One row of the distribution card: a subject, the share of the students of the month at each level and not marked, and how many stand at the top.
export type DistributionRow = { subjectId: string; name: string; parts: { share: number; tone: LevelTone }[]; notMarked: number; top: string; aria: string };

const percent = (count: number, total: number) => (total === 0 ? 0 : (count * 100) / total);

export function distributionRows(month: ReportProgressMonth): DistributionRow[] {
  return month.subjects.map((subject) => {
    const names = levelNamesOf(subject);
    const marked = subject.levels.reduce((sum, value) => sum + value, 0);
    const total = Math.max(month.students, marked);
    const notMarked = total - marked;
    const last = subject.levels.length - 1;
    return {
      subjectId: subject.subject_id,
      name: subject.name,
      parts: subject.levels.map((count, index) => ({ share: percent(count, total), tone: toneOf(index, subject.levels.length) })),
      notMarked,
      top: `${subject.levels[last] ?? 0} ${(names[last] ?? "").toLowerCase()}`,
      aria: `${subject.name}: ${subject.levels.map((count, index) => `${count} ${(names[index] ?? "").toLowerCase()}`).join(", ")}, ${notMarked} ${ReportProgressText.NOT_MARKED.toLowerCase()}`,
    };
  });
}

// The legend: the names of the scale when every subject has the same ones, else the lowest, the middle and the top level.
export function distributionLegend(month: ReportProgressMonth): { name: string; tone: LevelTone | null }[] {
  const all = new Set(month.subjects.map((subject) => levelNamesOf(subject).join("\u0000")));
  const names = all.size === 1 ? levelNamesOf(month.subjects[0]!) : null;
  const levels = names
    ? names.map((name, index) => ({ name, tone: toneOf(index, names.length) }))
    : [
        { name: ReportProgressText.LEVEL_LOWEST, tone: LevelTone.LOW },
        { name: ReportProgressText.LEVEL_MIDDLE, tone: LevelTone.MID },
        { name: ReportProgressText.LEVEL_TOP, tone: LevelTone.TOP },
      ];
  return [...levels, { name: ReportProgressText.NOT_MARKED, tone: null }];
}
