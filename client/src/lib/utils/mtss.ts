import { GENDER_LABEL, Gender, TEACHER_ROLE_LABEL, TeacherRole } from "#lib/constants/academic.ts";
import { MtssDurationText, MtssText } from "#lib/constants/copy.ts";
import { ALL, MtssClassColumn, MtssSortOrder, MtssStudentColumn, MtssStudentStatus, MtssView } from "#lib/constants/mtss.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { BadgeTone, SortDirection, type TableColumn } from "#lib/constants/ui.ts";
import type { MtssClassDetail } from "#lib/validation/mtss.ts";
import type { SortState } from "./table.ts";

// MTSS opens on the classes of the unit for a manager, and on the students a teacher works with for everyone else.
// Nothing for someone who may not read MTSS.
export const mtssView = (permissions: readonly string[]): MtssView | null => {
  if (!permissions.includes(Permission.MTSS_READ)) return null;
  return permissions.includes(Permission.MTSS_MANAGE) ? MtssView.CLASSES : MtssView.STUDENTS;
};

export const STUDENT_COLUMNS: readonly TableColumn[] = [
  { key: MtssStudentColumn.NAME, label: MtssText.COLUMN_NAME },
  { key: MtssStudentColumn.NIS, label: MtssText.COLUMN_NIS, sortable: true },
  { key: MtssStudentColumn.GRADE, label: MtssText.COLUMN_GRADE },
  { key: MtssStudentColumn.GENDER, label: MtssText.COLUMN_GENDER },
  { key: MtssStudentColumn.STATUS, label: MtssText.COLUMN_STATUS },
  { key: MtssStudentColumn.SE_TEACHER, label: MtssText.COLUMN_SE_TEACHER },
  { key: MtssStudentColumn.DURATION, label: MtssText.COLUMN_DURATION },
];

export const CLASS_COLUMNS: readonly TableColumn[] = [
  { key: MtssClassColumn.NAME, label: MtssText.COLUMN_CLASS },
  { key: MtssClassColumn.GRADE, label: MtssText.COLUMN_GRADE },
  { key: MtssClassColumn.STUDENTS, label: MtssText.COLUMN_STUDENTS },
  { key: MtssClassColumn.HOMEROOM, label: MtssText.COLUMN_HOMEROOM },
];

export const GENDER_FILTER_OPTIONS = [
  { value: ALL, label: MtssText.ALL_GENDERS },
  { value: Gender.MALE, label: GENDER_LABEL[Gender.MALE] },
  { value: Gender.FEMALE, label: GENDER_LABEL[Gender.FEMALE] },
] as const;

export const STATUS_FILTER_OPTIONS = [
  { value: MtssStudentStatus.ACTIVE, label: MtssText.STATUS_ACTIVE },
  { value: MtssStudentStatus.INACTIVE, label: MtssText.STATUS_INACTIVE },
] as const;

export const statusLabel = (active: boolean) => (active ? MtssText.STATUS_ACTIVE : MtssText.STATUS_INACTIVE);
export const statusTone = (active: boolean) => (active ? BadgeTone.SUCCESS : BadgeTone.NEUTRAL);

export const orderOf = (sort: SortState): MtssSortOrder => (sort?.direction === SortDirection.DESC ? MtssSortOrder.DESC : MtssSortOrder.ASC);

const DAY_MS = 86_400_000;
const DAYS_IN_MONTH = 30;
const DAYS_IN_YEAR = 365;

const plural = (count: number, one: MtssDurationText, many: MtssDurationText) => `${count} ${count === 1 ? one : many}`;

// How long a student has had an open case: days under a month, months under a year, then years. Empty without a case.
export function durationLabel(openSince: string | null, today: string): string {
  if (openSince === null) return "";
  const days = Math.max(0, Math.floor((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${openSince.slice(0, 10)}T00:00:00Z`)) / DAY_MS));
  if (days === 0) return MtssDurationText.TODAY;
  if (days < DAYS_IN_MONTH) return plural(days, MtssDurationText.DAY, MtssDurationText.DAYS);
  if (days < DAYS_IN_YEAR) return plural(Math.floor(days / DAYS_IN_MONTH), MtssDurationText.MONTH, MtssDurationText.MONTHS);
  return plural(Math.floor(days / DAYS_IN_YEAR), MtssDurationText.YEAR, MtssDurationText.YEARS);
}

const ROLE_ORDER: readonly TeacherRole[] = [TeacherRole.HOMEROOM, TeacherRole.SUPPORTING_HOMEROOM, TeacherRole.SUBJECT_TEACHER];

export enum TeacherColumn {
  NAME = "name",
  ROLE = "role",
  SUBJECT = "subject",
}

export const TEACHER_COLUMNS: readonly TableColumn[] = [
  { key: TeacherColumn.NAME, label: MtssText.COLUMN_TEACHER, sortable: true },
  { key: TeacherColumn.ROLE, label: MtssText.COLUMN_ROLE, sortable: true },
  { key: TeacherColumn.SUBJECT, label: MtssText.COLUMN_SUBJECT, sortable: true },
];

type ClassTeacher = MtssClassDetail["teachers"][number];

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

// Homeroom first, then by name, until a person sorts by something else.
export const TEACHER_INITIAL_SORT: SortState = { key: TeacherColumn.ROLE, direction: SortDirection.ASC };
