import { IepMonthSectionText, IepRunningText } from "#lib/constants/copy.ts";
import { IepReportStatus } from "#lib/constants/iep.ts";
import type { IepCalendarWeek, IepPlanItem } from "#lib/validation/iep.ts";
import type { IepReportItem } from "#lib/validation/iep-report.ts";
import { StageLevel } from "./iep-week-panel.ts";
import { monthWeekRows, type MonthRow } from "./iep-running.ts";
import { REPORT_STATUS_LABEL } from "./iep-report.ts";

// One month of the card of months: the one word of where it stands, a bar with a mark for each week and one for the report of the month, and
// all of it in words for the tooltip and for a reader that does not see the bar.
export type MonthPanelRow = MonthRow & {
  word: string;
  stages: StageLevel[];
  title: string;
  hasPlan: boolean;
};

const WAITING_TO_SEND = new Set<string>([
  IepReportStatus.GENERATED,
  IepReportStatus.REVISION_REQUESTED,
]);

export function monthPanelRow(
  row: MonthRow,
  calendar: readonly IepCalendarWeek[],
  plans: readonly IepPlanItem[],
  today: string,
): MonthPanelRow {
  const weeks = monthWeekRows(calendar, plans, row.month, today);
  const hasPlan =
    weeks.some((week) => week.plan !== null) ||
    plans.some((plan) => plan.month === row.month);
  const approved = weeks.filter(
    (week) => week.report?.status === IepReportStatus.APPROVED,
  ).length;
  const item: IepReportItem | null = row.item;
  const everyApproved = weeks.length > 0 && approved === weeks.length;
  const reportLevel =
    item === null
      ? StageLevel.NONE
      : item.status === IepReportStatus.APPROVED
        ? StageLevel.FULL
        : StageLevel.HALF;
  const stages = [
    ...weeks.map((week) =>
      week.report?.status === IepReportStatus.APPROVED
        ? StageLevel.FULL
        : week.report
          ? StageLevel.HALF
          : StageLevel.NONE,
    ),
    reportLevel,
  ];
  const progress = `${IepRunningText.IN_PROGRESS} ${approved}/${weeks.length}`;
  const word = !hasPlan
    ? IepRunningText.NO_PLAN_MONTH
    : item?.published_at
      ? IepRunningText.MONTH_SENT
      : item && !WAITING_TO_SEND.has(item.status)
        ? REPORT_STATUS_LABEL[item.status]
        : item?.status === IepReportStatus.REVISION_REQUESTED
          ? REPORT_STATUS_LABEL[item.status]
          : everyApproved && item
            ? IepRunningText.READY_TO_SEND
            : approved > 0 || item
              ? progress
              : IepRunningText.NOT_STARTED;
  return {
    ...row,
    word,
    stages,
    hasPlan,
    title: `${row.label}. ${word}. ${approved}/${weeks.length} ${IepMonthSectionText.WEEKS_APPROVED}`,
  };
}

export const monthPanelRows = (
  rows: readonly MonthRow[],
  calendar: readonly IepCalendarWeek[],
  plans: readonly IepPlanItem[],
  today: string,
): MonthPanelRow[] =>
  rows.map((row) => monthPanelRow(row, calendar, plans, today));
