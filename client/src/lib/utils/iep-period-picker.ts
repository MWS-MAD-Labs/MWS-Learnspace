import type { SectionItem } from "#lib/stores/iep-design.svelte.ts";
import type { IepPlanItem } from "#lib/validation/iep.ts";
import type { IepReportItem } from "#lib/validation/iep-report.ts";
import type { MonthPanelRow } from "./iep-month-panel.ts";
import { REPORT_STATUS_LABEL, reportPeriodShort } from "./iep-report.ts";
import { weekPanelRow } from "./iep-week-panel.ts";
import { planMonths, weeksOfMonth } from "./iep.ts";
import { IepReportType } from "#lib/constants/iep.ts";

// A period of the picker above a page: what it is called, the word of where it stands for the list, the same in full beside the picker, and
// whether there is something to open.
export type PeriodRow = { key: string; label: string; hint: string; status: string; title: string; disabled: boolean };

type Calendar = Parameters<typeof weeksOfMonth>[0];

// The weeks of the whole school year, oldest first, each with its month.
export const weekRows = (calendar: Calendar, plans: readonly IepPlanItem[]): (PeriodRow & { month: string })[] =>
  planMonths(calendar, plans).flatMap((month) =>
    weeksOfMonth(calendar, plans, month.value).map((week) => {
      const row = weekPanelRow(week);
      return { key: row.start, label: row.label, hint: row.word, status: row.lines.join(" · "), title: row.title, disabled: row.planId === null, month: month.value };
    }),
  );

// The months that have a week to open, for the choice of a month beside the weeks.
export const openMonths = (calendar: Calendar, plans: readonly IepPlanItem[], rows: readonly (PeriodRow & { month: string })[]) =>
  planMonths(calendar, plans).filter((month) => rows.some((row) => row.month === month.value && !row.disabled));

export const monthRows = (rows: readonly MonthPanelRow[]): PeriodRow[] => rows.map((row) => ({ key: row.month, label: row.label, hint: row.word, status: row.word, title: row.title, disabled: !row.hasPlan }));

// The mid semester reports of a student, oldest first.
export const midRows = (items: readonly IepReportItem[]): PeriodRow[] =>
  items
    .filter((item) => item.report_type === IepReportType.MID_SEMESTER)
    .sort((a, b) => a.period_start.localeCompare(b.period_start))
    .map((item) => {
      const label = reportPeriodShort(item.period_start, item.period_end);
      const status = REPORT_STATUS_LABEL[item.status];
      return { key: item.id, label, hint: status, status, title: `${label}. ${status}`, disabled: false };
    });

// The nearest period before or after the one looked at that can be opened; null at the end.
export function stepFrom(rows: readonly PeriodRow[], selected: string, step: -1 | 1): string | null {
  const at = rows.findIndex((row) => row.key === selected);
  if (at < 0) return null;
  for (let index = at + step; index >= 0 && index < rows.length; index += step) if (!rows[index]!.disabled) return rows[index]!.key;
  return null;
}

export const sectionLabel = (section: SectionItem) => `${section.number}. ${section.label}`;
