import { FedcRating } from "../generated/prisma/client";

// Points of each rating. Fixed here, so a client can never send its own score.
export const FEDC_RATING_POINTS: Record<FedcRating, number> = {
  [FedcRating.ALWAYS]: 3,
  [FedcRating.SOMETIMES]: 2,
  [FedcRating.NEVER]: 1,
  [FedcRating.WITH_ASSISTANCE]: 0,
};

export const FEDC_MAX_POINTS_PER_ITEM = 3;

// Version of an observation that was never saved.
export const EMPTY_OBSERVATION_VERSION = 0;

// Every action, in the filter of the observation audit log.
export const OBSERVATION_AUDIT_ALL = "ALL";

// A reader who opens the same answers again within this time is logged once.
export const OBSERVATION_VIEW_DEDUPE_MINUTES = 10;

export enum ObservationErrorMessage {
  INVALID_ACTION = "Action must be ALL, ASSIGNED, DRAFT_SAVED, COMPLETED, CANCELLED or VIEWED",
  RANGE_ORDER = "The start date must not be after the end date",
  RANGE_TOO_LONG = "The range can be at most 3 months",
  INVALID_ID = "Invalid id",
  INVALID_PAGE = "Page must be a positive whole number",
  INVALID_PAGE_SIZE = "Size must be a whole number from 1 to 100",
  INVALID_STATUS = "Status must be PENDING, IN_PROGRESS, COMPLETED or CANCELLED",
  PAST_DUE_DATE = "The due date can not be in the past",
  FUTURE_DATE = "The observation date can not be in the future",
  DEFINITION_NOT_FOUND = "Instrument not found",
  DEFINITION_PUBLISHED = "A published instrument can not be changed. Create a new version.",
  DEFINITION_NOT_PUBLISHED = "The instrument is not published yet",
  DEFINITION_TYPE_MISMATCH = "The key belongs to another type of instrument",
  DEFINITION_INVALID = "The instrument has no valid questions",
  DUPLICATE_MILESTONE = "Each milestone id can appear only once",
  DUPLICATE_ITEM = "Each item id can appear only once",
  ASSIGNMENT_NOT_FOUND = "Observation not found",
  STUDENT_NOT_FOUND = "Student not found",
  NOT_SUPPORTED_BY_TEACHER = "The teacher does not support this student",
  ALREADY_ASSIGNED = "This student already has an open observation with this instrument. Finish or cancel it first.",
  NOT_OPEN = "This observation is already completed or cancelled",
  NOT_YOURS = "Only the teacher it was assigned to can fill in this observation",
  VERSION_CONFLICT = "The observation was changed by someone else. Reload and try again.",
  UNKNOWN_ITEM = "An answer points at a question that is not in the instrument",
  DUPLICATE_ANSWER = "Each question can be answered only once",
  INCOMPLETE = "Every question must be answered before completing",
  REASON_REQUIRED = "A reason is required to cancel",
}
