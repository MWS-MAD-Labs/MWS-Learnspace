import { ObservationSummaryText } from "#lib/constants/copy.ts";
import { ObservationStatus } from "#lib/constants/observation.ts";
import { BadgeTone } from "#lib/constants/ui.ts";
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

// The four states of the Dashboard card, each with the tone of its dot.
export const summaryRows = (data: ObservationSummary) => [
  { label: ObservationSummaryText.WAITING, value: data.by_status[ObservationStatus.PENDING], tone: BadgeTone.NEUTRAL },
  { label: ObservationSummaryText.IN_PROGRESS, value: data.by_status[ObservationStatus.IN_PROGRESS], tone: BadgeTone.WARNING },
  { label: ObservationSummaryText.OVERDUE, value: data.overdue, tone: BadgeTone.DANGER },
  { label: ObservationSummaryText.COMPLETED, value: data.by_status[ObservationStatus.COMPLETED], tone: BadgeTone.SUCCESS },
];

export const summaryNote = (data: ObservationSummary) =>
  `${data.due_this_week} ${ObservationSummaryText.DUE_NOTE} · ${data.students_without_assignment} ${ObservationSummaryText.WITHOUT_NOTE}`;
