// Same values as the enums on the server (prisma schema).
export enum ObservationStatus {
  PENDING = "PENDING",
  IN_PROGRESS = "IN_PROGRESS",
  COMPLETED = "COMPLETED",
  CANCELLED = "CANCELLED",
}

export enum ObservationAction {
  ASSIGNED = "ASSIGNED",
  DRAFT_SAVED = "DRAFT_SAVED",
  COMPLETED = "COMPLETED",
  CANCELLED = "CANCELLED",
  VIEWED = "VIEWED",
}

// Every action, in the filter of the observation log. Same as the server.
export const OBSERVATION_AUDIT_ALL = "ALL";

export enum ObservationType {
  FEDC = "FEDC",
}

export enum FedcRating {
  ALWAYS = "ALWAYS",
  SOMETIMES = "SOMETIMES",
  NEVER = "NEVER",
  WITH_ASSISTANCE = "WITH_ASSISTANCE",
}

// The order a teacher sees the choices in.
export const FEDC_RATINGS: readonly FedcRating[] = [FedcRating.ALWAYS, FedcRating.SOMETIMES, FedcRating.NEVER, FedcRating.WITH_ASSISTANCE];

// Points of each choice. Same as the server, which does the scoring; shown to whoever writes an instrument.
export const FEDC_RATING_POINTS: Record<FedcRating, number> = {
  [FedcRating.ALWAYS]: 3,
  [FedcRating.SOMETIMES]: 2,
  [FedcRating.NEVER]: 1,
  [FedcRating.WITH_ASSISTANCE]: 0,
};

export const OPEN_STATUSES: readonly ObservationStatus[] = [ObservationStatus.PENDING, ObservationStatus.IN_PROGRESS];

// Version of an observation that was never saved. Same as the server.
export const EMPTY_OBSERVATION_VERSION = 0;
