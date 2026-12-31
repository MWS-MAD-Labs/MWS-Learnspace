import { IepPeriodColumnLabel, IepPeriodListText } from "#lib/constants/copy.ts";
import { IEP_NARRATIVE_STATUS_LABEL } from "#lib/constants/iep-report-narrative.ts";
import { IepReportType } from "#lib/constants/iep.ts";
import { iepNarrativeRoute, iepReportTrackerRoute } from "#lib/constants/routes.ts";
import type { TableColumn } from "#lib/constants/ui.ts";
import type { IepReportItem } from "#lib/validation/iep-report.ts";
import { IepTrackerParam, TRACKER_KIND } from "./iep-report-tracker.ts";
import { reportHomeRoute } from "./iep.ts";
import type { MonthPanelRow } from "./iep-month-panel.ts";
import { reportCell, reportPeriodLabel } from "./iep-report.ts";

// The Narrative tab shows the narratives by period, or, for those who review, the ones that wait for them across periods.
export enum NarrativeView {
  PERIOD = "period",
  AWAITING = "awaiting",
}

export const VIEW_PARAM = "view";

// The view the address names; the awaiting list only exists for a reviewer.
export const parseView = (value: string | null, reviewer: boolean): NarrativeView => (reviewer && value === NarrativeView.AWAITING ? NarrativeView.AWAITING : NarrativeView.PERIOD);

export const NARRATIVE_VIEW_OPTIONS = [
  { value: NarrativeView.PERIOD, label: IepPeriodListText.BY_PERIOD },
  { value: NarrativeView.AWAITING, label: IepPeriodListText.AWAITING },
];

export enum PeriodColumn {
  STUDENT = "student",
  STATUS = "status",
  NARRATIVE = "narrative",
  UPDATED = "updated",
}

export const NARRATIVE_LIST_COLUMNS: readonly TableColumn[] = [
  { key: PeriodColumn.STUDENT, label: IepPeriodColumnLabel.STUDENT },
  { key: PeriodColumn.NARRATIVE, label: IepPeriodColumnLabel.NARRATIVE },
  { key: PeriodColumn.STATUS, label: IepPeriodColumnLabel.STATUS },
];

export const DOCUMENT_LIST_COLUMNS: readonly TableColumn[] = [
  { key: PeriodColumn.STUDENT, label: IepPeriodColumnLabel.STUDENT },
  { key: PeriodColumn.STATUS, label: IepPeriodColumnLabel.STATUS },
  { key: PeriodColumn.UPDATED, label: IepPeriodColumnLabel.UPDATED },
];

// The kind named in the address of a list, Weekly when it names none that exists.
export const parseKind = (value: string | null): IepReportType => Object.values(IepReportType).find((type) => type === value) ?? IepReportType.WEEKLY;

export const periodOptions = (periods: readonly { period_start: string; period_end: string }[]) => periods.map((row) => ({ value: row.period_start, label: reportPeriodLabel(row.period_start, row.period_end) }));

// The period to open on: the one asked for when it exists, else the newest.
export const pickPeriod = (periods: readonly { period_start: string }[], asked: string | null): string => (periods.find((row) => row.period_start === asked) ?? periods[0])?.period_start ?? "";

// "Not started" until the first card is written, then "2/4 cards done".
export function narrativeProgress(item: IepReportItem): string {
  const narrative = item.narrative;
  if (!narrative || narrative.status === null) return IepPeriodListText.NOT_STARTED;
  return `${narrative.done}/${narrative.total} ${IepPeriodListText.CARDS}`;
}

export const narrativeStatusLabel = (item: IepReportItem): string | null => (item.narrative?.status ? IEP_NARRATIVE_STATUS_LABEL[item.narrative.status] : null);

// Where a row goes: the narrative of its report in the Narrative tab, the document of the student in the others.
export const periodRowHref = (item: IepReportItem, narrative: boolean) => (narrative ? iepNarrativeRoute(item.id) : reportHomeRoute(item.student.id, item));

export const periodCell = (item: IepReportItem, key: string) => (key === PeriodColumn.NARRATIVE ? narrativeProgress(item) : reportCell(item, key));

export const PERIOD_PARAM = "period";

// The old address of the list of a kind goes to the IEP tab of Reports. A weekly or monthly one keeps the period it names; the others were named by the
// first day of a semester, which is not the month their report is in.
export function oldListTarget(type: IepReportType, search: URLSearchParams): string {
  const period = search.get(PERIOD_PARAM);
  const dated = period !== null && /^\d{4}-\d{2}-\d{2}$/.test(period) && (type === IepReportType.WEEKLY || type === IepReportType.MONTHLY);
  return iepReportTrackerRoute({
    [IepTrackerParam.KIND]: TRACKER_KIND[type],
    ...(dated ? { [IepTrackerParam.MONTH]: period.slice(0, 7) } : {}),
    ...(dated && type === IepReportType.WEEKLY ? { [IepTrackerParam.WEEK]: period } : {}),
  });
}

// The card beside the table: what the periods of a kind are called, and a row for each period that has reports.
export const PERIOD_RAIL_TITLE: Record<IepReportType, IepPeriodListText> = {
  [IepReportType.WEEKLY]: IepPeriodListText.WEEKS,
  [IepReportType.MONTHLY]: IepPeriodListText.MONTHS,
  [IepReportType.MID_SEMESTER]: IepPeriodListText.SEMESTERS,
  [IepReportType.SEMESTER]: IepPeriodListText.SEMESTERS,
};

export const periodRailRows = (periods: readonly { period_start: string; period_end: string }[]): MonthPanelRow[] =>
  periods.map((row) => {
    const label = reportPeriodLabel(row.period_start, row.period_end);
    return { month: row.period_start, label, item: null, word: "", stages: [], title: label, hasPlan: true };
  });

// The students whose name has what was typed in it, whatever the case; all of them for nothing typed.
export const filterByName = (items: readonly IepReportItem[], text: string): IepReportItem[] => {
  const wanted = text.trim().toLowerCase();
  return wanted === "" ? [...items] : items.filter((item) => item.student.full_name.toLowerCase().includes(wanted));
};
