// Same values as the enums on the server (prisma schema).
export enum ObservationStatus {
  PENDING = "PENDING",
  IN_PROGRESS = "IN_PROGRESS",
  COMPLETED = "COMPLETED",
  CANCELLED = "CANCELLED",
}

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

export const OPEN_STATUSES: readonly ObservationStatus[] = [ObservationStatus.PENDING, ObservationStatus.IN_PROGRESS];

// Version of an observation that was never saved. Same as the server.
export const EMPTY_OBSERVATION_VERSION = 0;
