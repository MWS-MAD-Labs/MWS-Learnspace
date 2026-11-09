// Same values as the server (server/src/constants/iep.ts and the Prisma enums).
export enum IepPlanStatus {
  NOT_STARTED = "NOT_STARTED",
  DRAFT = "DRAFT",
  READY = "READY",
}

export enum IepOutstanding {
  NO_SUPPORT_TEACHER = "NO_SUPPORT_TEACHER",
  NO_PLAN = "NO_PLAN",
  NO_ACTIVE_GOAL = "NO_ACTIVE_GOAL",
  GOAL_WITHOUT_OWNER = "GOAL_WITHOUT_OWNER",
  NOT_READY = "NOT_READY",
}

export enum SpecialNeedType {
  LEARNING = "LEARNING",
  COGNITIVE = "COGNITIVE",
  COMMUNICATION = "COMMUNICATION",
  SOCIAL_EMOTIONAL = "SOCIAL_EMOTIONAL",
  PHYSICAL = "PHYSICAL",
  SENSORY = "SENSORY",
  OTHER = "OTHER",
}

export enum IepGoalStatus {
  ACTIVE = "ACTIVE",
  ACHIEVED = "ACHIEVED",
}

export enum IepReadiness {
  DRAFT = "DRAFT",
  READY = "READY",
}

// Where one week of evidence stands (same values as the server).
export enum IepEvidenceState {
  NOT_STARTED = "NOT_STARTED",
  DRAFT = "DRAFT",
  SUBMITTED = "SUBMITTED",
}

// Stands for "every plan" in the status select, which works with text values.
export const ALL_PLAN_STATUSES = "ALL";
