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
// The two reports of a semester, written the same way: the one up to the middle of it (its mid semester date) and the one up to its end.
export type PeriodKind = "MID_SEMESTER" | "SEMESTER";
export const PERIOD_KINDS: readonly PeriodKind[] = ["MID_SEMESTER", "SEMESTER"];
// Where the report of each kind ends in the semester, and the words for it.
export const PERIOD_KIND: Record<PeriodKind, { segment: string; title: string; endField: "half_end_date" | "end_date" }> = {
  MID_SEMESTER: { segment: "mid-semester-reports", title: "Mid Semester", endField: "half_end_date" },
  SEMESTER: { segment: "semester-reports", title: "Semester", endField: "end_date" },
};

export enum ReportLevel {
  FIRST = 1,
  SECOND = 2,
  THIRD = 3,
}

// A student is flagged for attention when they stand at the first level in at least this many subjects of the month.
export const ATTENTION_MIN_SUBJECTS = 2;

// The default names of the levels of each subject scale, lowest first; a unit may name its own (SubjectScaleSet).
export const SCALE_LEVEL_NAMES: Record<PrismaReportScale, readonly string[]> = {
  EXPLORING: ["Exploring", "Emerging", "Thriving"],
  BEGINNER: ["Beginner", "Developing", "Achieved"],
};

// The statuses in which the content of a report may be written: before it is sent, and after it was sent back.
export const EDITABLE_STATUSES: readonly ClassReportStatus[] = ["DRAFT", "REVISION_REQUESTED"];

// The photos of a monthly report are added until it is sent: after approval they are its Final Check.
// Photos are reviewed with the narrative: they change until it is approved, and after that only through Back to Draft.
export const PHOTO_STATUSES: readonly ClassReportStatus[] = ["DRAFT", "REVISION_REQUESTED"];
export const photosOpen = (report: { status: ClassReportStatus; delivery_state: string | null }) => PHOTO_STATUSES.includes(report.status) && report.delivery_state !== "SENT";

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

// How far a month is written, as the card of months draws it.
export enum ReportRailStage {
  NONE = "NONE",
  HALF = "HALF",
  FULL = "FULL",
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
  INVALID_KIND = "Unknown kind of report",
  INVALID_OBJECTIVE_ID = "Invalid objective id",
  OBJECTIVE_UNKNOWN = "An objective is not one of this subject",
  OBJECTIVE_REPEATED = "An objective is listed twice",
  SECTION_NOT_FOUND = "The subject is not in this report",
  NOT_WRITER = "Only the teacher of this subject, or the homeroom teacher when it has none, writes it",
  NOT_EDITABLE = "The report is with the reviewers and cannot be changed",
  PHOTOS_MISSING = "Every student needs at least one highlight photo before the report is sent",
  PERIOD_PHOTOS_MISSING = "Every student needs a formal photo, a signature photo and a photo in every event of Excellence before the report is sent",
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
  PERIOD_MONTH = "This month has the Mid Semester or Semester report instead of a monthly one",
  STUDENT_NOT_IN_CLASS = "The student is not in this class",
  NOT_HOMEROOM = "Only the homeroom teacher of the class writes this",
  INVALID_STUDENT_ID = "Invalid student id",
  INVALID_LEVEL = "A level is from 1 to 3",
  INVALID_SCALE = "The scale must be one of the scales",
  INVALID_GRADE_ID = "Invalid grade id",
  INVALID_UNIT_ID = "Invalid unit id",
  GRADE_NOT_FOUND = "Grade not found",
  GRADE_SUBJECTS_FROM_CENTRAL = "The subjects of this grade are set in Central: only their scale can be chosen here",
  SUBJECT_NOT_FOUND = "A subject was not found",
  SUBJECT_REPEATED = "A subject is listed twice",
  SUBJECTS_REQUIRED = "The subjects are required",
  INVALID_SUBJECT_ID = "Invalid subject id",
  INVALID_LEVEL_TEXT = "The level must be a whole number from 1 to 3",
  TOO_MANY_TEXTS = "There are too many kept texts: remove one first",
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
  GALLERY_FULL = "A student has at most 6 gallery photos",
  NOT_READY = "Every student must be done in every activity before the report is sent",
  HEALTH_UNAVAILABLE = "The health of the student could not be read from Central; try again later",
  NOT_HEALTH_WRITER = "Only the homeroom teacher changes the health of the report",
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
