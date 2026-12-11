import type { AttendanceQuery } from "#lib/constants/api.ts";
import { AttendanceChangeKind } from "#lib/constants/attendance.ts";
import { AuditColumnLabel, AuditKindLabel, AuditText, ClassText, RecapText } from "#lib/constants/copy.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { BadgeTone, type TableColumn } from "#lib/constants/ui.ts";
import type { AttendanceAuditItem } from "#lib/validation/attendance.ts";
import { addDays, isWithinCalendarMonths, weekdayDateLabel } from "./school-date.ts";

// Stands for "every class" in the class select, which works with text values.
export const ALL_CLASSES = "all";

export type AuditFilters = { from: string; to: string; classId: string; search: string; kind: AttendanceChangeKind };

export enum AuditColumn {
  WHEN = "when",
  BY = "by",
  KIND = "kind",
  CLASS = "class",
  STUDENT = "student",
  DATE = "date",
  FROM = "from",
  TO = "to",
  ACTIONS = "actions",
}

export const AUDIT_COLUMNS: readonly TableColumn[] = [
  { key: AuditColumn.WHEN, label: AuditColumnLabel.WHEN },
  { key: AuditColumn.BY, label: AuditColumnLabel.BY },
  { key: AuditColumn.KIND, label: AuditColumnLabel.KIND },
  { key: AuditColumn.CLASS, label: AuditColumnLabel.CLASS },
  { key: AuditColumn.STUDENT, label: AuditColumnLabel.STUDENT },
  { key: AuditColumn.DATE, label: AuditColumnLabel.DATE },
  { key: AuditColumn.FROM, label: AuditColumnLabel.FROM },
  { key: AuditColumn.TO, label: AuditColumnLabel.TO },
  { key: AuditColumn.ACTIONS, label: "", accessibleLabel: AuditColumnLabel.ACTIONS, width: "3rem" },
];

export const AUDIT_KIND_LABEL: Record<AttendanceChangeKind, AuditKindLabel> = {
  [AttendanceChangeKind.ALL]: AuditKindLabel.ALL,
  [AttendanceChangeKind.SUBMITTED]: AuditKindLabel.SUBMITTED,
  [AttendanceChangeKind.CORRECTED]: AuditKindLabel.CORRECTED,
};

export const AUDIT_KIND_OPTIONS = Object.values(AttendanceChangeKind).map((kind) => ({ value: kind, label: AUDIT_KIND_LABEL[kind] }));

// The last seven days, ending today.
export const defaultAuditFilters = (today: string): AuditFilters => ({
  from: addDays(today, -6),
  to: today,
  classId: ALL_CLASSES,
  search: "",
  kind: AttendanceChangeKind.ALL,
});

export const auditFiltersChanged = (filters: AuditFilters, today: string) => {
  const initial = defaultAuditFilters(today);
  return (Object.keys(initial) as (keyof AuditFilters)[]).some((key) => filters[key] !== initial[key]);
};

// The same rules as the server, so a bad range never leaves the browser.
export function auditFilterProblem(filters: Pick<AuditFilters, "from" | "to">): string | null {
  if (!filters.from || !filters.to) return AuditText.PICK_RANGE;
  if (filters.from > filters.to) return RecapText.RANGE_ORDER;
  if (!isWithinCalendarMonths(filters.from, filters.to, LIMITS.AUDIT_MONTHS_MAX)) return RecapText.RANGE_TOO_LONG;
  return null;
}

// Only what the user chose is sent: no class means every class, and the default type is left out.
export function auditParams(filters: AuditFilters, page: number, size: number): Partial<Record<AttendanceQuery, string>> {
  const search = filters.search.trim();
  return {
    from: filters.from,
    to: filters.to,
    class_id: filters.classId === ALL_CLASSES ? undefined : filters.classId,
    search: search || undefined,
    kind: filters.kind === AttendanceChangeKind.ALL ? undefined : filters.kind,
    page: String(page),
    size: String(size),
  } as Partial<Record<AttendanceQuery, string>>;
}

// The shape Pagination reads. start and end are 1-based, 0 when there is nothing.
export function auditSlice(paging: { page: number; size: number; total: number; total_pages: number }, shown: number) {
  const start = shown === 0 ? 0 : (paging.page - 1) * paging.size + 1;
  return { page: paging.page, totalPages: paging.total_pages, total: paging.total, start, end: shown === 0 ? 0 : start + shown - 1 };
}

// Text cells, one value each. Status cells are drawn by the table.
// At the end of the filters: "128 changes".
export const auditCount = (total: number) => `${total} ${total === 1 ? AuditText.CHANGE_ONE : AuditText.CHANGE_MANY}`;

// A correction stands out from a first record.
export const AUDIT_KIND_TONE: Record<AttendanceChangeKind, BadgeTone> = {
  [AttendanceChangeKind.ALL]: BadgeTone.NEUTRAL,
  [AttendanceChangeKind.SUBMITTED]: BadgeTone.NEUTRAL,
  [AttendanceChangeKind.CORRECTED]: BadgeTone.WARNING,
};

export function auditCell(item: AttendanceAuditItem, key: string, formatTime: (iso: string) => string): string {
  switch (key) {
    case AuditColumn.WHEN:
      return formatTime(item.changed_at);
    case AuditColumn.BY:
      return item.changed_by_name ?? item.changed_by;
    case AuditColumn.KIND:
      return AUDIT_KIND_LABEL[item.kind];
    case AuditColumn.CLASS:
      return item.class.name;
    case AuditColumn.STUDENT:
      return item.student.full_name;
    case AuditColumn.DATE:
      return weekdayDateLabel(item.attendance_date);
    default:
      return ClassText.EMPTY_VALUE;
  }
}
