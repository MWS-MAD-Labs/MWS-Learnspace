import { SCHOOL_TIME_ZONE } from "../constants/attendance";
import { isTestEnvironment } from "../constants/environment";
import { logger } from "../lib/logger";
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
