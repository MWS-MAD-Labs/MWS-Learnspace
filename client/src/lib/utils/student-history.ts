import { ObservationColumnLabel, StudentHistoryText } from "#lib/constants/copy.ts";
import type { TableColumn } from "#lib/constants/ui.ts";
import type { ObservationHistoryItem } from "#lib/validation/observation.ts";

export enum HistoryColumn {
  DATE = "date",
  INSTRUMENT = "instrument",
  TEACHER = "teacher",
  TOTAL = "total",
  ACTIONS = "actions",
}

export const HISTORY_COLUMNS: readonly TableColumn[] = [
  { key: HistoryColumn.DATE, label: StudentHistoryText.DATE },
  { key: HistoryColumn.INSTRUMENT, label: StudentHistoryText.INSTRUMENT },
  { key: HistoryColumn.TEACHER, label: StudentHistoryText.TEACHER },
  { key: HistoryColumn.TOTAL, label: StudentHistoryText.TOTAL },
  { key: HistoryColumn.ACTIONS, label: ObservationColumnLabel.ACTIONS },
];

export function historyCell(item: ObservationHistoryItem, key: string): string {
  switch (key) {
    case HistoryColumn.DATE:
      return item.fedc.observation_date;
    case HistoryColumn.INSTRUMENT:
      return `${item.definition.title} v${item.definition.version}`;
    case HistoryColumn.TEACHER:
      return item.assigned_to.name;
    case HistoryColumn.TOTAL:
      return `${item.fedc.total_score}/${item.fedc.max_score}`;
    default:
      return "";
  }
}
