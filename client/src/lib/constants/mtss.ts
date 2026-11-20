// The values MTSS interventions keep in fixed sets, as on the server (server/src/generated/prisma and constants/mtss-tier.ts).
export enum MtssTier {
  TIER_1 = "TIER_1",
  TIER_2 = "TIER_2",
  TIER_3 = "TIER_3",
}

export enum MtssInterventionStatus {
  ACTIVE = "ACTIVE",
  PAUSED = "PAUSED",
  COMPLETED = "COMPLETED",
}

export enum MtssProgressMode {
  QUANTITATIVE = "QUANTITATIVE",
  QUALITATIVE = "QUALITATIVE",
}

export enum MtssDirection {
  HIGHER_IS_BETTER = "HIGHER_IS_BETTER",
  LOWER_IS_BETTER = "LOWER_IS_BETTER",
}

export enum MtssCriterion {
  TARGET_ONCE = "TARGET_ONCE",
  TARGET_TWICE_IN_ROW = "TARGET_TWICE_IN_ROW",
  TARGET_THREE_IN_ROW = "TARGET_THREE_IN_ROW",
  TARGET_HELD_TWO_WEEKS = "TARGET_HELD_TWO_WEEKS",
  CONSISTENT_TWICE_IN_ROW = "CONSISTENT_TWICE_IN_ROW",
  CONSISTENT_THREE_IN_ROW = "CONSISTENT_THREE_IN_ROW",
}

export enum MtssFrequency {
  BIWEEKLY = "BIWEEKLY",
  WEEKLY = "WEEKLY",
  TWICE_WEEKLY = "TWICE_WEEKLY",
  DAILY = "DAILY",
}

export enum MtssSignal {
  EMERGING = "EMERGING",
  DEVELOPING = "DEVELOPING",
  CONSISTENT = "CONSISTENT",
}

export enum MtssSafetyOutcome {
  CLEAR_FOR_MTSS = "CLEAR_FOR_MTSS",
  PARALLEL_FORMAL_PATHWAY = "PARALLEL_FORMAL_PATHWAY",
  STOP_AND_ESCALATE = "STOP_AND_ESCALATE",
}

// The six facts of the safety screen, named as the server's fields.
export enum MtssSafetyFact {
  IMMEDIATE_DANGER = "immediate_danger",
  SAFETY_CONCERN = "safeguarding",
  SELF_HARM_OR_THREAT = "self_harm_or_threat",
  MEDICAL_CONCERN = "medical_concern",
  DEVELOPMENTAL_NEED = "developmental_need",
  FORMAL_REQUEST = "formal_request",
}

// The parts of the form that starts an intervention. Safety is left out for Tier 1.
export enum InterventionSection {
  STUDENT = "student",
  FOCUS_AREA = "focus_area",
  TIER = "tier",
  GOAL = "goal",
  STRATEGY = "strategy",
  SCHEDULE = "schedule",
  SAFETY = "safety",
}

export enum InterventionColumn {
  STUDENT = "student",
  FOCUS_AREA = "focus_area",
  TIER = "tier",
  STRATEGY = "strategy",
  OWNER = "owner",
  STATUS = "status",
  PROGRESS = "progress",
  NEXT_CHECK_IN = "next_check_in",
}

export enum MtssSkipReason {
  STUDENT_ABSENT = "STUDENT_ABSENT",
  SCHOOL_HOLIDAY = "SCHOOL_HOLIDAY",
  SCHEDULE_CONFLICT = "SCHEDULE_CONFLICT",
  TEACHER_UNAVAILABLE = "TEACHER_UNAVAILABLE",
}

export enum MtssWeeklyFocus {
  CONTINUE = "CONTINUE",
  TRY_SOMETHING_NEW = "TRY_SOMETHING_NEW",
  NEEDS_SUPPORT = "NEEDS_SUPPORT",
}

export enum MtssPauseReason {
  STUDENT_ABSENT_LONG = "STUDENT_ABSENT_LONG",
  SCHOOL_BREAK = "SCHOOL_BREAK",
  WAITING_FOR_TEAM = "WAITING_FOR_TEAM",
  OTHER = "OTHER",
}

export enum MtssOutcome {
  GOAL_MET = "GOAL_MET",
  PARTIAL_PROGRESS = "PARTIAL_PROGRESS",
  NO_PROGRESS = "NO_PROGRESS",
  STUDENT_LEFT = "STUDENT_LEFT",
  NO_LONGER_NEEDED = "NO_LONGER_NEEDED",
}

export enum MtssNextStep {
  FADE = "FADE",
  CONTINUE_SAME_SUPPORT = "CONTINUE_SAME_SUPPORT",
  INTENSIFY = "INTENSIFY",
  CLOSE = "CLOSE",
}

// What the catalog lists: what is in use, what was retired, or both. The values are what the server reads.
export enum CatalogShow {
  ACTIVE = "true",
  RETIRED = "false",
  ALL = "all",
}

export enum FocusAreaColumn {
  NAME = "name",
  UNIVERSAL = "universal",
  RULES = "rules",
  STATUS = "status",
  CREATED_BY = "created_by",
  ACTIONS = "actions",
}

export enum GoalColumn {
  TITLE = "title",
  FOCUS_AREA = "focus_area",
  TIERS = "tiers",
  MEASURE = "measure",
  CRITERIA = "criteria",
  STATUS = "status",
  CREATED_BY = "created_by",
  ACTIONS = "actions",
}

// What was done to an intervention, as the server writes it down.
export enum MtssChangeAction {
  STARTED = "INTERVENTION_STARTED",
  EDITED = "INTERVENTION_EDITED",
  PAUSED = "INTERVENTION_PAUSED",
  RESUMED = "INTERVENTION_RESUMED",
  ENDED = "INTERVENTION_ENDED",
  OWNER_CHANGED = "INTERVENTION_OWNER_CHANGED",
  CHECK_IN_RECORDED = "CHECK_IN_RECORDED",
  CHECK_IN_EDITED = "CHECK_IN_EDITED",
}

export enum HistoryColumn {
  WHEN = "when",
  WHAT = "what",
  BY = "by",
}

// Where a check-in stands in the plan: written, skipped, due now, late, or still to come.
export enum PlanStatus {
  DONE = "done",
  SKIPPED = "skipped",
  DUE = "due",
  OVERDUE = "overdue",
  UPCOMING = "upcoming",
}

export enum StrategyColumn {
  NAME = "name",
  FOCUS_AREAS = "focus_areas",
  TIERS = "tiers",
  DURATION = "duration",
  FORMAT = "format",
  STATUS = "status",
  CREATED_BY = "created_by",
  ACTIONS = "actions",
}

export enum CheckInColumn {
  DUE = "due",
  DATE = "date",
  STATUS = "status",
  VALUE = "value",
  REASON = "reason",
  FOCUS = "focus",
  NOTE = "note",
  AUTHOR = "author",
  ACTIONS = "actions",
}

// Columns of the tables inside the form: the students to choose from and the strategies.
export enum InterventionPickColumn {
  NAME = "name",
  NIS = "nis",
  GRADE = "grade",
  GENDER = "gender",
  ACTION = "action",
}

export enum OwnerPickColumn {
  PICK = "pick",
  NAME = "name",
  EMAIL = "email",
}

export enum StrategyPickColumn {
  PICK = "pick",
  NAME = "name",
  OVERVIEW = "overview",
  DURATION = "duration",
  FORMAT = "format",
}

export const ALL = "ALL" as const;
