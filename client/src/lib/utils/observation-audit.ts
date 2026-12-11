import type { ObservationAuditQuery } from "#lib/constants/api.ts";
import { ObservationActionLabel, ObservationAuditColumnLabel, ObservationAuditText } from "#lib/constants/copy.ts";
import { OBSERVATION_AUDIT_ALL, ObservationAction } from "#lib/constants/observation.ts";
import { BadgeTone, type TableColumn } from "#lib/constants/ui.ts";
import type { ObservationAuditItem } from "#lib/validation/observation.ts";
import { addDays } from "./school-date.ts";

export type ObservationAuditFilters = { from: string; to: string; action: ObservationAction | typeof OBSERVATION_AUDIT_ALL; search: string };

export enum ObservationAuditColumn {
  WHEN = "when",
  BY = "by",
  ACTION = "action",
  STUDENT = "student",
  NIS = "nis",
  INSTRUMENT = "instrument",
}

export const OBSERVATION_AUDIT_COLUMNS: readonly TableColumn[] = [
  { key: ObservationAuditColumn.WHEN, label: ObservationAuditColumnLabel.WHEN },
  { key: ObservationAuditColumn.BY, label: ObservationAuditColumnLabel.BY },
  { key: ObservationAuditColumn.ACTION, label: ObservationAuditColumnLabel.ACTION },
  { key: ObservationAuditColumn.STUDENT, label: ObservationAuditColumnLabel.STUDENT },
  { key: ObservationAuditColumn.NIS, label: ObservationAuditColumnLabel.NIS },
  { key: ObservationAuditColumn.INSTRUMENT, label: ObservationAuditColumnLabel.INSTRUMENT },
];

export const ACTION_LABEL: Record<ObservationAction, ObservationActionLabel> = {
  [ObservationAction.ASSIGNED]: ObservationActionLabel.ASSIGNED,
  [ObservationAction.DRAFT_SAVED]: ObservationActionLabel.DRAFT_SAVED,
  [ObservationAction.COMPLETED]: ObservationActionLabel.COMPLETED,
  [ObservationAction.CANCELLED]: ObservationActionLabel.CANCELLED,
  [ObservationAction.VIEWED]: ObservationActionLabel.VIEWED,
};

// Completed and cancelled stand out; the rest are quiet.
export const ACTION_TONE: Record<ObservationAction, BadgeTone> = {
  [ObservationAction.ASSIGNED]: BadgeTone.NEUTRAL,
  [ObservationAction.DRAFT_SAVED]: BadgeTone.INFO,
  [ObservationAction.COMPLETED]: BadgeTone.SUCCESS,
  [ObservationAction.CANCELLED]: BadgeTone.DANGER,
  [ObservationAction.VIEWED]: BadgeTone.NEUTRAL,
};

// At the end of the filters: "86 entries".
export const observationAuditCount = (total: number) => `${total} ${total === 1 ? ObservationAuditText.ENTRY_ONE : ObservationAuditText.ENTRY_MANY}`;

export const ACTION_OPTIONS: { value: ObservationAuditFilters["action"]; label: string }[] = [
  { value: OBSERVATION_AUDIT_ALL, label: ObservationActionLabel.ALL },
  ...Object.values(ObservationAction).map((action) => ({ value: action, label: ACTION_LABEL[action] })),
];

// The last seven days, ending today.
export const defaultObservationAuditFilters = (today: string): ObservationAuditFilters => ({
  from: addDays(today, -6),
  to: today,
  action: OBSERVATION_AUDIT_ALL,
  search: "",
});

export const observationAuditFiltersChanged = (filters: ObservationAuditFilters, today: string) => {
  const initial = defaultObservationAuditFilters(today);
  return (Object.keys(initial) as (keyof ObservationAuditFilters)[]).some((key) => filters[key] !== initial[key]);
};

// Only what the user chose is sent: the default action is left out.
export function observationAuditParams(filters: ObservationAuditFilters, page: number, size: number): Partial<Record<ObservationAuditQuery, string>> {
  const search = filters.search.trim();
  return {
    from: filters.from,
    to: filters.to,
    action: filters.action === OBSERVATION_AUDIT_ALL ? undefined : filters.action,
    search: search || undefined,
    page: String(page),
    size: String(size),
  } as Partial<Record<ObservationAuditQuery, string>>;
}

export function observationAuditCell(item: ObservationAuditItem, key: string, formatTime: (iso: string) => string): string {
  switch (key) {
    case ObservationAuditColumn.WHEN:
      return formatTime(item.changed_at);
    case ObservationAuditColumn.BY:
      return item.changed_by_name ?? item.changed_by;
    case ObservationAuditColumn.ACTION:
      return ACTION_LABEL[item.action];
    case ObservationAuditColumn.STUDENT:
      return item.student.full_name;
    case ObservationAuditColumn.NIS:
      return item.student.nis ?? "-";
    case ObservationAuditColumn.INSTRUMENT:
      return `${item.definition.title} v${item.definition.version}`;
    default:
      return "";
  }
}
