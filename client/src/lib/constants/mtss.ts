// The values the MTSS roster keeps in fixed sets. Same names and values as the server (server/src/constants/mtss.ts).
export enum MtssStudentStatus {
  ACTIVE = "ACTIVE",
  INACTIVE = "INACTIVE",
}

export enum MtssStudentSort {
  NIS = "nis",
}

export enum MtssSortOrder {
  ASC = "asc",
  DESC = "desc",
}

// What a person opens MTSS on: the classes of a unit, or the students they teach or support.
export enum MtssView {
  CLASSES = "classes",
  STUDENTS = "students",
}

export enum MtssStudentColumn {
  NAME = "name",
  NIS = "nis",
  GRADE = "grade",
  GENDER = "gender",
  STATUS = "status",
  SE_TEACHER = "se_teacher",
  DURATION = "duration",
}

export enum MtssClassColumn {
  NAME = "name",
  GRADE = "grade",
  STUDENTS = "students",
  HOMEROOM = "homeroom",
}

export const ALL = "ALL" as const;
