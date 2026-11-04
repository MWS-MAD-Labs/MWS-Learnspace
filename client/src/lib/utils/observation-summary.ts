import { ObservationSummaryColumnLabel, ObservationSummaryText } from "#lib/constants/copy.ts";
import { ObservationStatus } from "#lib/constants/observation.ts";
import { TableAlignment, type TableColumn } from "#lib/constants/ui.ts";
import type { ObservationSummary } from "#lib/validation/observation.ts";

export enum ObservationSummaryColumn {
  TEACHER = "teacher",
  EMAIL = "email",
  WAITING = "waiting",
  IN_PROGRESS = "in-progress",
  OVERDUE = "overdue",
  COMPLETED = "completed",
}

export const OBSERVATION_SUMMARY_COLUMNS: readonly TableColumn[] = [
  { key: ObservationSummaryColumn.TEACHER, label: ObservationSummaryColumnLabel.TEACHER },
  { key: ObservationSummaryColumn.EMAIL, label: ObservationSummaryColumnLabel.EMAIL },
  { key: ObservationSummaryColumn.WAITING, label: ObservationSummaryColumnLabel.WAITING, align: TableAlignment.RIGHT },
  { key: ObservationSummaryColumn.IN_PROGRESS, label: ObservationSummaryColumnLabel.IN_PROGRESS, align: TableAlignment.RIGHT },
  { key: ObservationSummaryColumn.OVERDUE, label: ObservationSummaryColumnLabel.OVERDUE, align: TableAlignment.RIGHT },
  { key: ObservationSummaryColumn.COMPLETED, label: ObservationSummaryColumnLabel.COMPLETED, align: TableAlignment.RIGHT },
];

export const summaryTiles = (data: ObservationSummary) => [
  { label: ObservationSummaryText.WAITING, value: String(data.by_status[ObservationStatus.PENDING]) },
  { label: ObservationSummaryText.IN_PROGRESS, value: String(data.by_status[ObservationStatus.IN_PROGRESS]) },
  { label: ObservationSummaryText.OVERDUE, value: String(data.overdue) },
  { label: ObservationSummaryText.COMPLETED, value: String(data.by_status[ObservationStatus.COMPLETED]) },
  { label: ObservationSummaryText.DUE_THIS_WEEK, value: String(data.due_this_week) },
  { label: ObservationSummaryText.WITHOUT_ASSIGNMENT, value: String(data.students_without_assignment) },
];

// Nothing to show: no observation of any kind, and nobody waiting for one.
export const summaryIsEmpty = (data: ObservationSummary) =>
  Object.values(data.by_status).every((count) => count === 0) && data.students_without_assignment === 0;

export const teacherCell = (teacher: ObservationSummary["teachers"][number], key: string): string => {
  switch (key) {
    case ObservationSummaryColumn.TEACHER:
      return teacher.name;
    case ObservationSummaryColumn.EMAIL:
      return teacher.email;
    case ObservationSummaryColumn.WAITING:
      return String(teacher.pending);
    case ObservationSummaryColumn.IN_PROGRESS:
      return String(teacher.in_progress);
    case ObservationSummaryColumn.OVERDUE:
      return String(teacher.overdue);
    default:
      return String(teacher.completed);
  }
};
