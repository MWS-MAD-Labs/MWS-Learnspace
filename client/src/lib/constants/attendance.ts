import { AttendanceColumnLabel, AttendanceStatusText, AttendanceStepText } from "./copy.ts";
import type { TableColumn } from "./ui.ts";

// Same values as AttendanceChangeKind on the server: which entries of the audit log to list.
export enum AttendanceChangeKind {
  ALL = "ALL",
  SUBMITTED = "SUBMITTED",
  CORRECTED = "CORRECTED",
}

// Same values as the AttendanceStatus enum on the server.
export enum AttendanceStatus {
  PRESENT = "PRESENT",
  LATE = "LATE",
  SICK = "SICK",
  EXCUSED_ABSENCE = "EXCUSED_ABSENCE",
  UNEXCUSED_ABSENCE = "UNEXCUSED_ABSENCE",
}

export const ATTENDANCE_STATUS_LABEL: Record<AttendanceStatus, AttendanceStatusText> = {
  [AttendanceStatus.PRESENT]: AttendanceStatusText.PRESENT,
  [AttendanceStatus.LATE]: AttendanceStatusText.LATE,
  [AttendanceStatus.SICK]: AttendanceStatusText.SICK,
  [AttendanceStatus.EXCUSED_ABSENCE]: AttendanceStatusText.EXCUSED_ABSENCE,
  [AttendanceStatus.UNEXCUSED_ABSENCE]: AttendanceStatusText.UNEXCUSED_ABSENCE,
};

export enum AttendanceStatusTone {
  SUCCESS = "success",
  WARNING = "warning",
  DANGER = "danger",
  INFO = "info",
  PRIMARY = "primary",
}

export enum AttendanceProgressTone {
  WARNING = "warning",
  INFO = "info",
  SUCCESS = "success",
  DANGER = "danger",
}

export const ATTENDANCE_STATUS_TONE: Record<AttendanceStatus, AttendanceStatusTone> = {
  [AttendanceStatus.PRESENT]: AttendanceStatusTone.SUCCESS,
  [AttendanceStatus.LATE]: AttendanceStatusTone.WARNING,
  [AttendanceStatus.SICK]: AttendanceStatusTone.DANGER,
  [AttendanceStatus.EXCUSED_ABSENCE]: AttendanceStatusTone.INFO,
  [AttendanceStatus.UNEXCUSED_ABSENCE]: AttendanceStatusTone.PRIMARY,
};

export const ATTENDANCE_STATUS_OPTIONS = Object.values(AttendanceStatus).map((status) => ({
  value: status,
  label: ATTENDANCE_STATUS_LABEL[status],
}));

// The three steps of recording a day.
export enum AttendanceStep {
  MARK = "mark",
  REVIEW = "review",
  SUBMIT = "submit",
}

export const ATTENDANCE_STEPS = [
  { id: AttendanceStep.MARK, label: AttendanceStepText.MARK },
  { id: AttendanceStep.REVIEW, label: AttendanceStepText.REVIEW },
  { id: AttendanceStep.SUBMIT, label: AttendanceStepText.SUBMIT },
] as const;

// Same as the server: "today" follows the school's clock, not the browser's.
export const SCHOOL_TIME_ZONE = "Asia/Jakarta";

// Same as the server: these statuses need a note saying why.
export const STATUSES_NEEDING_NOTES: readonly AttendanceStatus[] = [
  AttendanceStatus.LATE,
  AttendanceStatus.SICK,
  AttendanceStatus.EXCUSED_ABSENCE,
];

export const ATTENDANCE_STATUS_ABBREVIATION: Record<AttendanceStatus, string> = {
  [AttendanceStatus.PRESENT]: "P",
  [AttendanceStatus.LATE]: "L",
  [AttendanceStatus.SICK]: "S",
  [AttendanceStatus.EXCUSED_ABSENCE]: "E",
  [AttendanceStatus.UNEXCUSED_ABSENCE]: "U",
};

export enum AttendanceColumn {
  SELECT = "select",
  NUMBER = "number",
  NIS = "nis",
  STUDENT = "student",
  STATUS = "status",
  MINUTES = "minutes",
  ACTIONS = "actions",
}

export const ATTENDANCE_COLUMNS: readonly TableColumn[] = [
  { key: AttendanceColumn.SELECT, label: AttendanceColumnLabel.SELECT },
  { key: AttendanceColumn.NUMBER, label: AttendanceColumnLabel.NUMBER },
  { key: AttendanceColumn.NIS, label: AttendanceColumnLabel.NIS },
  { key: AttendanceColumn.STUDENT, label: AttendanceColumnLabel.STUDENT },
  { key: AttendanceColumn.STATUS, label: AttendanceColumnLabel.STATUS },
  { key: AttendanceColumn.MINUTES, label: AttendanceColumnLabel.MINUTES },
  { key: AttendanceColumn.ACTIONS, label: AttendanceColumnLabel.ACTIONS },
];
