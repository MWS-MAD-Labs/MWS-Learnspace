// The values MTSS keeps in fixed sets. Same names and values as the server (server/src/generated/prisma and constants/mtss.ts).
export enum MtssArea {
  LITERACY = "LITERACY",
  MATHEMATICS = "MATHEMATICS",
  INDONESIAN = "INDONESIAN",
  ENGLISH = "ENGLISH",
  BEHAVIOR = "BEHAVIOR",
  SEL = "SEL",
  ATTENDANCE = "ATTENDANCE",
  OTHER = "OTHER",
}

export enum MtssTier {
  TIER_1 = "TIER_1",
  TIER_2 = "TIER_2",
  TIER_3 = "TIER_3",
}

export enum MtssCaseStatus {
  INTAKE = "INTAKE",
  DATA_REVIEW = "DATA_REVIEW",
  PLANNING = "PLANNING",
  ACTIVE = "ACTIVE",
  UNDER_REVIEW = "UNDER_REVIEW",
  MONITORING = "MONITORING",
  CLOSED = "CLOSED",
}

export enum MtssSafetyOutcome {
  CLEAR_FOR_MTSS = "CLEAR_FOR_MTSS",
  PARALLEL_FORMAL_PATHWAY = "PARALLEL_FORMAL_PATHWAY",
  STOP_AND_ESCALATE = "STOP_AND_ESCALATE",
}

export enum MtssTeamRole {
  LEAD = "LEAD",
  MEMBER = "MEMBER",
}

export enum MtssDecisionType {
  CONTINUE_TIER_1 = "CONTINUE_TIER_1",
  START_TARGETED = "START_TARGETED",
  CHANGE_SUPPORT = "CHANGE_SUPPORT",
  INTENSIFY = "INTENSIFY",
  FADE = "FADE",
  CLOSE = "CLOSE",
}

export enum MtssDecisionStatus {
  PROPOSED = "PROPOSED",
  APPROVED = "APPROVED",
  REJECTED = "REJECTED",
  WITHDRAWN = "WITHDRAWN",
}

// Which strategies the library shows. Retired ones and both are for a manager.
export enum MtssActiveFilter {
  TRUE = "true",
  FALSE = "false",
  ALL = "all",
}

// The four steps of the form that opens a case, in the order they are taken.
export enum MtssCaseStep {
  STUDENT = "student",
  CONCERN = "concern",
  SAFETY = "safety",
  REVIEW = "review",
}

// The two views of the MTSS page.
export enum MtssTab {
  CASES = "cases",
  STRATEGIES = "strategies",
  DECISIONS = "decisions",
}

// The six facts of the safety screen, in the order they are asked.
export enum MtssSafetyFact {
  IMMEDIATE_DANGER = "immediate_danger",
  SAFEGUARDING = "safeguarding",
  SELF_HARM_OR_THREAT = "self_harm_or_threat",
  MEDICAL_CONCERN = "medical_concern",
  DEVELOPMENTAL_NEED = "developmental_need",
  FORMAL_REQUEST = "formal_request",
}

// Every status that is not CLOSED: the case is still being worked.
export const OPEN_CASE_STATUSES: readonly MtssCaseStatus[] = [
  MtssCaseStatus.INTAKE,
  MtssCaseStatus.DATA_REVIEW,
  MtssCaseStatus.PLANNING,
  MtssCaseStatus.ACTIVE,
  MtssCaseStatus.UNDER_REVIEW,
  MtssCaseStatus.MONITORING,
];

export const ALL = "ALL" as const;
