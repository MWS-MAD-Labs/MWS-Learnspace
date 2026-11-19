import { GENDER_LABEL, Gender, TEACHER_ROLE_LABEL, TeacherRole } from "#lib/constants/academic.ts";
import { RosterDurationText, RosterText } from "#lib/constants/copy.ts";
import { ALL, RosterColumn, SortOrder, StudentStatus, TeacherColumn } from "#lib/constants/roster.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { BadgeTone, SortDirection, type TableColumn } from "#lib/constants/ui.ts";
import type { ClassTeacher } from "#lib/validation/roster.ts";
import type { SortState } from "./table.ts";

// How long a student has had an open MTSS case is only for someone who may read MTSS.
export const canSeeDuration = (permissions: readonly string[]) => permissions.includes(Permission.MTSS_READ);

// The columns of a student list. How long a student has been in MTSS is only for someone who may read MTSS.
export const rosterColumns = (showDuration: boolean, showActions = false): readonly TableColumn[] => [
  { key: RosterColumn.NAME, label: RosterText.COLUMN_NAME },
  { key: RosterColumn.NIS, label: RosterText.COLUMN_NIS, sortable: true },
  { key: RosterColumn.GRADE, label: RosterText.COLUMN_GRADE },
  { key: RosterColumn.GENDER, label: RosterText.COLUMN_GENDER },
  { key: RosterColumn.STATUS, label: RosterText.COLUMN_STATUS },
  { key: RosterColumn.SE_TEACHER, label: RosterText.COLUMN_SE_TEACHER },
  ...(showDuration ? [{ key: RosterColumn.DURATION, label: RosterText.COLUMN_DURATION }] : []),
  ...(showActions ? [{ key: RosterColumn.ACTIONS, label: RosterText.COLUMN_ACTIONS }] : []),
];

export const GENDER_FILTER_OPTIONS = [
  { value: ALL, label: RosterText.ALL_GENDERS },
  { value: Gender.MALE, label: GENDER_LABEL[Gender.MALE] },
  { value: Gender.FEMALE, label: GENDER_LABEL[Gender.FEMALE] },
] as const;

export const STATUS_FILTER_OPTIONS = [
  { value: StudentStatus.ACTIVE, label: RosterText.STATUS_ACTIVE },
  { value: StudentStatus.INACTIVE, label: RosterText.STATUS_INACTIVE },
] as const;

export const statusLabel = (active: boolean) => (active ? RosterText.STATUS_ACTIVE : RosterText.STATUS_INACTIVE);
export const statusTone = (active: boolean) => (active ? BadgeTone.SUCCESS : BadgeTone.NEUTRAL);

export const orderOf = (sort: SortState): SortOrder => (sort?.direction === SortDirection.DESC ? SortOrder.DESC : SortOrder.ASC);

const DAY_MS = 86_400_000;
const DAYS_IN_MONTH = 30;
const DAYS_IN_YEAR = 365;

const plural = (count: number, one: RosterDurationText, many: RosterDurationText) => `${count} ${count === 1 ? one : many}`;

// How long a student has had an open case: days under a month, months under a year, then years. Empty without a case.
export function durationLabel(openSince: string | null, today: string): string {
  if (openSince === null) return "";
  const days = Math.max(0, Math.floor((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${openSince.slice(0, 10)}T00:00:00Z`)) / DAY_MS));
  if (days === 0) return RosterDurationText.TODAY;
  if (days < DAYS_IN_MONTH) return plural(days, RosterDurationText.DAY, RosterDurationText.DAYS);
  if (days < DAYS_IN_YEAR) return plural(Math.floor(days / DAYS_IN_MONTH), RosterDurationText.MONTH, RosterDurationText.MONTHS);
  return plural(Math.floor(days / DAYS_IN_YEAR), RosterDurationText.YEAR, RosterDurationText.YEARS);
}

const ROLE_ORDER: readonly TeacherRole[] = [TeacherRole.HOMEROOM, TeacherRole.SUPPORTING_HOMEROOM, TeacherRole.SUBJECT_TEACHER];

export const TEACHER_COLUMNS: readonly TableColumn[] = [
  { key: TeacherColumn.NAME, label: RosterText.COLUMN_TEACHER, sortable: true },
  { key: TeacherColumn.ROLE, label: RosterText.COLUMN_ROLE, sortable: true },
  { key: TeacherColumn.SUBJECT, label: RosterText.COLUMN_SUBJECT, sortable: true },
];

// What a column sorts by. The role sorts in the order of the roles (homeroom first), not by its letters.
export function teacherSortValue(teacher: ClassTeacher, key: string): string {
  switch (key) {
    case TeacherColumn.NAME:
      return teacher.name;
    case TeacherColumn.ROLE:
      return String(ROLE_ORDER.indexOf(teacher.role)).padStart(2, "0");
    default:
      return teacher.subject ?? "";
  }
}

export const teacherSearchTexts = (teacher: ClassTeacher): string[] => [teacher.name, TEACHER_ROLE_LABEL[teacher.role], teacher.subject ?? ""];

// Homeroom first, until a person sorts by something else.
export const TEACHER_INITIAL_SORT: SortState = { key: TeacherColumn.ROLE, direction: SortDirection.ASC };
