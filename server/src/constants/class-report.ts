// Who writes a subject of the class monthly report of a class: the subject teachers of the class for it, or the homeroom teachers when it has none.
export enum ReportSubjectSource {
  SUBJECT_TEACHER = "SUBJECT_TEACHER",
  HOMEROOM = "HOMEROOM",
}

// The scale a subject is marked on: three levels, named one way or the other. A student is marked at a level from 1 to 3.
import type { ReportScale as PrismaReportScale } from "../generated/prisma/client";
export { ClassReportDecision, ClassReportDeliveryState, ClassReportKind, ClassReportStatus, ReportScale } from "../generated/prisma/client";
import type { ClassReportStatus } from "../generated/prisma/client";

// The parts of a report a teacher keeps words for, and where each is written. The highlight has a text for each level; the others have one text.
export enum ClassReportTextField {
  FOCUS = "focus",
  HIGHLIGHT = "highlight",
  ACCOMPLISHMENTS = "accomplishments",
  AREAS_OF_GROWTH = "areas_of_growth",
  GOALS_NEXT_MONTH = "goals_next_month",
  CLASSROOM_SUPPORT = "classroom_support",
  PARENTAL_SUPPORT = "parental_support",
  CLOSING = "closing",
}

// The two reports of a semester, written the same way: the one up to the middle of it (its mid semester date) and the one up to its end.
export type PeriodKind = "MID_SEMESTER" | "SEMESTER";
export const PERIOD_KINDS: readonly PeriodKind[] = ["MID_SEMESTER", "SEMESTER"];
// Where the report of each kind ends in the semester, and the words for it.
export const PERIOD_KIND: Record<PeriodKind, { segment: string; title: string; endField: "half_end_date" | "end_date" }> = {
  MID_SEMESTER: { segment: "mid-semester-reports", title: "Mid Semester", endField: "half_end_date" },
  SEMESTER: { segment: "semester-reports", title: "Semester", endField: "end_date" },
};

// Which parts each kind of report has, and whether the words may be for one subject: the parts about the whole student (the homeroom parts of the month) are not for a subject.
export const TEXT_FIELDS: Record<"MONTHLY" | "MID_SEMESTER" | "SEMESTER", { field: ClassReportTextField; leveled: boolean; perSubject: boolean }[]> = {
  MONTHLY: [
    { field: ClassReportTextField.FOCUS, leveled: false, perSubject: true },
    { field: ClassReportTextField.HIGHLIGHT, leveled: true, perSubject: true },
    { field: ClassReportTextField.AREAS_OF_GROWTH, leveled: false, perSubject: false },
    { field: ClassReportTextField.GOALS_NEXT_MONTH, leveled: false, perSubject: false },
    { field: ClassReportTextField.CLASSROOM_SUPPORT, leveled: false, perSubject: false },
    { field: ClassReportTextField.PARENTAL_SUPPORT, leveled: false, perSubject: false },
    { field: ClassReportTextField.CLOSING, leveled: false, perSubject: false },
  ],
  MID_SEMESTER: [
    { field: ClassReportTextField.FOCUS, leveled: false, perSubject: true },
    { field: ClassReportTextField.ACCOMPLISHMENTS, leveled: false, perSubject: true },
    { field: ClassReportTextField.AREAS_OF_GROWTH, leveled: false, perSubject: true },
    { field: ClassReportTextField.CLASSROOM_SUPPORT, leveled: false, perSubject: true },
    { field: ClassReportTextField.PARENTAL_SUPPORT, leveled: false, perSubject: true },
    { field: ClassReportTextField.CLOSING, leveled: false, perSubject: true },
  ],
  SEMESTER: [
    { field: ClassReportTextField.FOCUS, leveled: false, perSubject: true },
    { field: ClassReportTextField.ACCOMPLISHMENTS, leveled: false, perSubject: true },
    { field: ClassReportTextField.AREAS_OF_GROWTH, leveled: false, perSubject: true },
    { field: ClassReportTextField.CLASSROOM_SUPPORT, leveled: false, perSubject: true },
    { field: ClassReportTextField.PARENTAL_SUPPORT, leveled: false, perSubject: true },
    { field: ClassReportTextField.CLOSING, leveled: false, perSubject: true },
  ],
};

export enum ReportLevel {
  FIRST = 1,
  SECOND = 2,
  THIRD = 3,
}

// A student is flagged for attention when they stand at the first level in at least this many subjects of the month.
export const ATTENTION_MIN_SUBJECTS = 2;

// The names of the three levels of each scale, from the first to the third.
export const SCALE_LEVEL_NAMES: Record<PrismaReportScale, readonly [string, string, string]> = {
  EXPLORING: ["Exploring", "Emerging", "Thriving"],
  BEGINNER: ["Beginner", "Developing", "Achieved"],
};

// The statuses in which the content of a report may be written: before it is sent, and after it was sent back.
export const EDITABLE_STATUSES: readonly ClassReportStatus[] = ["DRAFT", "REVISION_REQUESTED"];

// What a person may do with the sending of a report to the guardians.
export enum ClassReportDeliveryAction {
  SEND_NOW = "SEND_NOW",
}

// The stages of the review, and what a reviewer may do at one.
// What a reviewer looks at in the queue of reports of the classes.
export enum ClassReportQueue {
  AWAITING = "AWAITING",
  REVISION_REQUESTED = "REVISION_REQUESTED",
  APPROVED = "APPROVED",
  ALL = "ALL",
}

export enum ClassReportStage {
  COORDINATOR = "COORDINATOR",
  DIRECTOR = "DIRECTOR",
}

export enum ClassReportCommand {
  APPROVE = "APPROVE",
  REQUEST_REVISION = "REQUEST_REVISION",
}

export const REPORT_MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

// How much of a student is written for a subject, or for the whole student.
export enum ReportProgress {
  EMPTY = "EMPTY",
  PARTIAL = "PARTIAL",
  DONE = "DONE",
}

export enum ClassReportErrorMessage {
  FILL_SUBJECT_MISMATCH = "A highlight names its subject, and a part of the homeroom teacher does not",
  INVALID_MONTH = "The month must be written as YYYY-MM",
  INVALID_OBJECTIVE_ID = "Invalid objective id",
  OBJECTIVE_UNKNOWN = "An objective is not one of this subject",
  OBJECTIVE_REPEATED = "An objective is listed twice",
  SECTION_NOT_FOUND = "The subject is not in this report",
  NOT_WRITER = "Only the teacher of this subject, or the homeroom teacher when it has none, writes it",
  NOT_EDITABLE = "The report is with the reviewers and cannot be changed",
  NOT_READY = "Every student must be done in every subject and the homeroom parts before the report is sent",
  NOT_WAITING = "The report is not waiting for this review",
  NOT_APPROVED = "Only an approved report is sent to the guardians",
  ALREADY_SENT = "The report was already sent to the guardians",
  NO_GUARDIAN = "No student of the class has a guardian to send the report to",
  NOT_SENDER = "Only the homeroom teacher of the class or the coordinator sends the report",
  NOTHING_TO_RESEND = "Every guardian has the notice already",
  PORTAL_CLOSED = "The family portal is closed, so no notice can be sent",
  INVALID_DELIVERY_ACTION = "The action must be one of the actions",
  PHOTO_NO_FILE = "Choose a photo to add",
  PHOTO_TYPE = "A photo must be a JPEG, PNG or WebP picture",
  PHOTO_TOO_BIG = "The photo is too big",
  PHOTO_TOO_SMALL = "The photo is too small: it must be at least 800 by 600",
  PHOTO_UNREADABLE = "The photo could not be read",
  PHOTO_TOO_MANY = "The student has the most photos already",
  PHOTO_NOT_FOUND = "Photo not found",
  INVALID_PHOTO_ID = "Invalid photo id",
  COMMENT_REQUIRED = "A reason is required to send the report back",
  VERSION_CONFLICT = "The data changed, reload and try again",
  STUDENT_NOT_IN_CLASS = "The student is not in this class",
  NOT_HOMEROOM = "Only the homeroom teacher of the class writes this",
  INVALID_STUDENT_ID = "Invalid student id",
  INVALID_LEVEL = "A level is from 1 to 3",
  INVALID_SCALE = "The scale must be one of the scales",
  INVALID_GRADE_ID = "Invalid grade id",
  GRADE_NOT_FOUND = "Grade not found",
  GRADE_SUBJECTS_FROM_CENTRAL = "The subjects of this grade are set in Central: only their scale can be chosen here",
  SUBJECT_NOT_FOUND = "A subject was not found",
  SUBJECT_REPEATED = "A subject is listed twice",
  SUBJECTS_REQUIRED = "The subjects are required",
  INVALID_SUBJECT_ID = "Invalid subject id",
  INVALID_LEVEL_TEXT = "The level must be a whole number from 1 to 3",
  INVALID_TEXT_PART = "That part of the report has no words to keep for this kind of report, level, or subject",
  TOO_MANY_TEXTS = "There are too many kept texts: remove one first",
  TEXT_NOT_FOUND = "Level text not found",
  INVALID_QUEUE = "The queue must be one of the queues",
  INVALID_STAGE = "The stage must be one of the review stages",
  INVALID_PAGE = "The page must be a whole number from 1",
  INVALID_PAGE_SIZE = "The page size is not allowed",
  MERGE_SAME_SUBJECT = "A subject cannot be merged into itself",
  MERGE_INTO_REQUIRED = "The subject to merge into is required",
}

// The pillars of the philosophy of the school, in the order the Mid Semester report has them.
// Subjects in the order of the philosophy of the school: by pillar, the ones under none last, then by name. The same in the monthly and the Mid Semester report.
export const byPillarThenName = (left: { name: string; pillar: (typeof REPORT_PILLAR_ORDER)[number] | null }, right: { name: string; pillar: (typeof REPORT_PILLAR_ORDER)[number] | null }) => {
  const rank = (pillar: (typeof REPORT_PILLAR_ORDER)[number] | null) => (pillar === null ? REPORT_PILLAR_ORDER.length : REPORT_PILLAR_ORDER.indexOf(pillar));
  return rank(left.pillar) - rank(right.pillar) || left.name.localeCompare(right.name);
};

export const REPORT_PILLAR_ORDER = ["ARTISTIC_ABILITY", "PRACTICAL_SKILLS", "PASSION", "INTELLECT", "NATURALISTIC_ABILITY", "EXCELLENCE", "SOCIAL_RESPONSIBILITY", "SPIRITUAL_WELL_BEING"] as const;

// What the teacher says of a student in an activity; the first four count for the activity to be done, the closing line is free.
export const MID_REQUIRED_TEXTS = ["accomplishments", "areas_of_growth", "classroom_support", "parental_support"] as const;
export const MID_TEXT_FIELDS = [...MID_REQUIRED_TEXTS, "closing"] as const;

export enum MidSemesterErrorMessage {
  INVALID_SEMESTER_ID = "Invalid semester id",
  SEMESTER_NOT_FOUND = "The semester is not one of this class",
  NO_MID_DATE = "The semester has no mid semester date yet",
  ACTIVITY_NOT_FOUND = "The activity is not in this report",
  NOT_ACTIVITY_WRITER = "Only the teacher of this activity, or the homeroom teacher when it has none, writes it",
  PHOTO_MAIN_NOT_FOUND = "The student has no main photo yet",
  GALLERY_FULL = "The activity has the most photos already",
  NOT_READY = "Every student must be done in every activity before the report is sent",
}

// The vaccines the school asks for, in the order of the checklist, as Central names them, with what the report calls each.
export const VACCINES = ["POLIO", "DPT", "MEASLES", "HEPATITIS_B", "BCG", "MMR", "COVID_1", "COVID_2"] as const;
export type VaccineKey = (typeof VACCINES)[number];
export const VACCINE_LABEL: Record<VaccineKey, string> = {
  POLIO: "Polio:",
  DPT: "DPT:",
  MEASLES: "Measles:",
  HEPATITIS_B: "Hepatitis B:",
  BCG: "BCG:",
  MMR: "MMR:",
  COVID_1: "Covid-19 Vaccine 1",
  COVID_2: "Covid-19 Vaccine 2",
};
