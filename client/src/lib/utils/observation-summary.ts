import { ObservationSummaryText } from "#lib/constants/copy.ts";
import { ObservationStatus } from "#lib/constants/observation.ts";
import type { ObservationSummary } from "#lib/validation/observation.ts";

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
