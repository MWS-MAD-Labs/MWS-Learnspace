import { CENTRAL_TIMEOUT_MS } from "./central";
import { LIMITS } from "./limits";

export enum SyncJob {
  ACADEMIC_YEARS = "academic-years",
  CLASSES = "classes",
  STUDENTS = "students",
  SUPPORTS = "supports",
  PC = "pc",
  GUARDIANS = "guardians",
  IEP_CATALOG = "iep-catalog",
}

export enum SyncStatus {
  COMPLETED = "COMPLETED",
  SKIPPED = "SKIPPED",
}

// A class sync writes a few hundred rows in one transaction; Prisma's 5s default is too tight.
export const SYNC_TRANSACTION_TIMEOUT_MS = 30_000;

const MS_PER_SECOND = 1000;
const SYNC_LOCK_MARGIN_SECONDS = 60;

// Covers the slowest possible run (two lists at max pages, each page at the
// timeout, then the transaction), so the lock never expires mid-run. About 18
// minutes, under the 30 minute schedule.
// The guardian list can run to more pages, so its lock lasts as long as that slowest run.
export const GUARDIAN_SYNC_LOCK_TTL_SECONDS =
  (LIMITS.GUARDIAN_PAGES_MAX * CENTRAL_TIMEOUT_MS + SYNC_TRANSACTION_TIMEOUT_MS) / MS_PER_SECOND + SYNC_LOCK_MARGIN_SECONDS;

export const SYNC_LOCK_TTL_SECONDS =
  (2 * LIMITS.CENTRAL_PAGES_MAX * CENTRAL_TIMEOUT_MS + SYNC_TRANSACTION_TIMEOUT_MS) / MS_PER_SECOND +
  SYNC_LOCK_MARGIN_SECONDS;
