import { SCHOOL_TIME_ZONE } from "../constants/attendance";
import { isTestEnvironment } from "../constants/environment";
import { logger } from "../lib/logger";
import { ClassReportDeliveryService } from "../service/class-report-delivery-service";
import { IepReportAutomationService } from "../service/iep-report-automation-service";
import { IepReportDeliveryService } from "../service/iep-report-delivery-service";
import { IepPlanAutomationService } from "../service/iep-plan-automation-service";
import { todayIn } from "../utils/date";

const MS_PER_HOUR = 3_600_000;

declare global {
  var __planSchedulerTimer: ReturnType<typeof setInterval> | undefined;
}

async function runPlanJobs() {
  try {
    const created = await IepPlanAutomationService.run(todayIn(SCHOOL_TIME_ZONE));
    if (created > 0) logger.info("Weekly plans drafted", { created });
    const written = await IepReportAutomationService.run();
    if (written > 0) logger.info("Summary reports built", { written });
    const sent = await IepReportDeliveryService.run(todayIn(SCHOOL_TIME_ZONE));
    if (sent > 0) logger.info("Weekly reports sent to guardians", { sent });
    const classSent = await ClassReportDeliveryService.run(todayIn(SCHOOL_TIME_ZONE));
    if (classSent > 0) logger.info("Class monthly reports sent to guardians", { sent: classSent });
  } catch (error) {
    logger.error("Weekly plans failed", { error: String(error) });
  }
}

// Looks once an hour, and once at start as a catch-up, for the students whose week has no plan yet. A week that has one is
// left alone, so a second look the same day makes nothing. The global guard keeps hot reload from starting a second timer.
export function startPlanScheduler() {
  if (isTestEnvironment()) return;
  clearInterval(globalThis.__planSchedulerTimer);
  globalThis.__planSchedulerTimer = setInterval(runPlanJobs, MS_PER_HOUR);
  void runPlanJobs();
}
