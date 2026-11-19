// The student list of a class and of MTSS, as on the server (server/src/constants/roster.ts).
export enum StudentStatus {
  ACTIVE = "ACTIVE",
  INACTIVE = "INACTIVE",
}

export enum StudentSort {
  NIS = "nis",
}

export enum SortOrder {
  ASC = "asc",
  DESC = "desc",
}

export enum RosterColumn {
  NAME = "name",
  NIS = "nis",
  GRADE = "grade",
  GENDER = "gender",
  STATUS = "status",
  SE_TEACHER = "se_teacher",
  DURATION = "duration",
  ACTIONS = "actions",
}

export enum TeacherColumn {
  NAME = "name",
  ROLE = "role",
  SUBJECT = "subject",
}

export const ALL = "ALL" as const;
