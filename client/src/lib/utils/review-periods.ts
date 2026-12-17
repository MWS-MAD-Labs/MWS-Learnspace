import { ReviewChainText, ReviewKind } from "#lib/constants/class-narrative.ts";
import { ReportSetupConfirmText } from "#lib/constants/class-report.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { monthLabel } from "#lib/utils/class-report.ts";
import type { AcademicYear } from "#lib/validation/academic.ts";
import type { ChainVersion } from "#lib/validation/class-report.ts";

// The period a chain version starts from: "" from the start, else its month ("YYYY-MM").
export const FROM_START = "";

const CLASS_KINDS: readonly ReviewKind[] = [ReviewKind.CLASS_REPORT, ReviewKind.CLASS_MID_SEMESTER, ReviewKind.CLASS_SEMESTER];

// Only the class report chains have versions by period; an IEP chain is one for every period.
export const hasPeriods = (kind: ReviewKind) => CLASS_KINDS.includes(kind);

export const startOf = (version: ChainVersion) => version.effective_from ?? FROM_START;

export const addMonths = (month: string, count: number) => {
  const [year, number] = month.split("-").map(Number) as [number, number];
  const date = new Date(Date.UTC(year, number - 1 + count, 1));
  return date.toISOString().slice(0, 7);
};

const monthsOf = (year: AcademicYear) => {
  const first = year.start_date.slice(0, 7);
  const last = year.end_date ? year.end_date.slice(0, 7) : addMonths(first, 11);
  const months: string[] = [];
  for (let month = first; month <= last && months.length < 24; month = addMonths(month, 1)) months.push(month);
  return months;
};

type Period = { value: string; label: string };

// The periods a chain can start from: the months (monthly), or the semester starts (Mid Semester, Semester), of this school year and later ones, up to a
// year ahead. A period with its own version stays listed even when it is older, and is marked as set.
export function periodOptions(kind: ReviewKind, years: readonly AcademicYear[], versions: readonly ChainVersion[], today: string): Period[] {
  const limit = addMonths(today.slice(0, 7), LIMITS.REVIEW_EFFECTIVE_MONTHS_AHEAD);
  const current = years.filter((year) => (year.end_date ?? "9999-12-31") >= today);
  const semesters = years.flatMap((year) => year.semesters.map((semester) => ({ value: semester.start_date.slice(0, 7), label: `${semester.name}, ${year.name}` })));
  const offered: Period[] =
    kind === ReviewKind.CLASS_REPORT
      ? current.flatMap(monthsOf).map((month) => ({ value: month, label: monthLabel(month) }))
      : semesters.filter((row) => current.some((year) => year.semesters.some((semester) => semester.start_date.slice(0, 7) === row.value)));
  const set = new Set(versions.map(startOf));
  const kept = [...set].filter((value) => value !== FROM_START).map((value) => ({ value, label: semesters.find((row) => row.value === value && kind !== ReviewKind.CLASS_REPORT)?.label ?? monthLabel(value) }));
  const byValue = new Map<string, Period>();
  for (const row of [...offered.filter((row) => row.value <= limit), ...kept]) if (!byValue.has(row.value)) byValue.set(row.value, row);
  const periods = [{ value: FROM_START, label: ReviewChainText.FROM_START as string }, ...[...byValue.values()].sort((a, b) => a.value.localeCompare(b.value))];
  return periods.map((row) => ({ value: row.value, label: set.has(row.value) ? `${row.label} · ${ReviewChainText.SET_MARK}` : row.label }));
}

// The name of a period in a sentence: "the start", or the period without its mark.
export const sinceName = (options: readonly Period[], value: string) => (value === FROM_START ? ReviewChainText.THE_START : periodName(options, value));

// The name of a period without its mark.
export const periodName = (options: readonly Period[], value: string) => {
  const label = options.find((row) => row.value === value)?.label ?? (value === FROM_START ? ReviewChainText.FROM_START : monthLabel(value));
  return label.replace(` · ${ReviewChainText.SET_MARK}`, "");
};

// The version that starts at the period, if it has one.
export const versionAt = (versions: readonly ChainVersion[], period: string) => versions.find((version) => startOf(version) === period) ?? null;

// The version used for a period: the latest that starts on or before it.
export const versionInForce = (versions: readonly ChainVersion[], period: string) =>
  [...versions].sort((a, b) => startOf(a).localeCompare(startOf(b))).filter((version) => startOf(version) <= period).at(-1) ?? null;

// The version before the one that starts at the period, which its periods go back to when it is taken away.
export const versionBefore = (versions: readonly ChainVersion[], period: string) =>
  [...versions].sort((a, b) => startOf(a).localeCompare(startOf(b))).filter((version) => startOf(version) < period).at(-1) ?? null;

// Said before a version is taken away: where its periods go back to.
export const removeVersionMessage = (period: string, previous: string | null) =>
  previous === null ? `${period} ${ReportSetupConfirmText.REMOVE_VERSION_NONE}` : `${period} ${ReportSetupConfirmText.REMOVE_VERSION_BACK} ${previous}.`;
