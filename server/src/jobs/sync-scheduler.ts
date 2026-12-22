import { SCHOOL_TIME_ZONE } from "../constants/attendance";
import { isTestEnvironment } from "../constants/environment";
import { env } from "../lib/env";
import { logger } from "../lib/logger";
import { todayIn } from "../utils/date";
import { AcademicSyncService } from "../service/academic-sync-service";
import { ClassSyncService } from "../service/class-sync-service";
import { StudentSyncService } from "../service/student-sync-service";
import { GuardianSyncService } from "../service/guardian-sync-service";
import { IepPlanAutomationService } from "../service/iep-plan-automation-service";
import { SupportSyncService } from "../service/support-sync-service";
import { PcSyncService } from "../service/pc-sync-service";
import { IepCatalogSyncService } from "../service/iep-catalog-sync-service";

const MS_PER_MINUTE = 60_000;

declare global {
  var __syncSchedulerTimer: ReturnType<typeof setInterval> | undefined;
  var __syncSchedulerRunning: boolean | undefined;
}

// A short interval can come round before the last run ends: that tick is skipped.
async function runSyncs() {
  if (globalThis.__syncSchedulerRunning) return;
  globalThis.__syncSchedulerRunning = true;
  try {
    await runAll();
  } finally {
    globalThis.__syncSchedulerRunning = false;
  }
}

// Each sync refers to the one before: years, classes, students, then support teachers, PC rooms and guardians.
async function runAll() {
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
    await PcSyncService.syncPc();
  } catch (error) {
    logger.error("PC sync failed", { error: String(error) });
  }
  try {
    await GuardianSyncService.syncGuardians();
  } catch (error) {
    logger.error("Guardian sync failed", { error: String(error) });
  }
  try {
    await IepCatalogSyncService.syncIepCatalog();
  } catch (error) {
    logger.error("IEP catalog sync failed", { error: String(error) });
  }
  // The students and the SE teachers are in: the plans of every student with one are prepared at once, not at the next hour.
  try {
    const created = await IepPlanAutomationService.run(todayIn(SCHOOL_TIME_ZONE));
    if (created > 0) logger.info("Weekly plans prepared", { created });
  } catch (error) {
    logger.error("Weekly plans failed", { error: String(error) });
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
