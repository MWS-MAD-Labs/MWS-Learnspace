import { isTestEnvironment } from "../constants/environment";
import { env } from "../lib/env";
import { logger } from "../lib/logger";
import { AcademicSyncService } from "../service/academic-sync-service";
import { ClassSyncService } from "../service/class-sync-service";
import { StudentSyncService } from "../service/student-sync-service";
import { GuardianSyncService } from "../service/guardian-sync-service";
import { SupportSyncService } from "../service/support-sync-service";

const MS_PER_MINUTE = 60_000;

declare global {
  var __syncSchedulerTimer: ReturnType<typeof setInterval> | undefined;
}

// Each sync refers to the one before: years, classes, students, then support teachers and guardians.
async function runSyncs() {
  try {
    await AcademicSyncService.syncAcademicYears();
  } catch (error) {
    logger.error("Academic sync failed", { error: String(error) });
  }
  try {
    await ClassSyncService.syncClasses();
  } catch (error) {
    logger.error("Class sync failed", { error: String(error) });
  }
  try {
    await StudentSyncService.syncStudents();
  } catch (error) {
    logger.error("Student sync failed", { error: String(error) });
  }
  try {
    await SupportSyncService.syncSupports();
  } catch (error) {
    logger.error("Support sync failed", { error: String(error) });
  }
  try {
    await GuardianSyncService.syncGuardians();
  } catch (error) {
    logger.error("Guardian sync failed", { error: String(error) });
  }
}

// Runs once at start, then every CENTRAL_SYNC_INTERVAL_MINUTES. The global guard
// keeps hot reload from starting a second timer.
export function startSyncScheduler() {
  if (isTestEnvironment() || env.CENTRAL_SYNC_INTERVAL_MINUTES === 0) return;

  clearInterval(globalThis.__syncSchedulerTimer);
  globalThis.__syncSchedulerTimer = setInterval(runSyncs, env.CENTRAL_SYNC_INTERVAL_MINUTES * MS_PER_MINUTE);
  void runSyncs();
}
