import { isTestEnvironment } from "../constants/environment";
import { logger } from "../lib/logger";
import { PortalNoticeService } from "../service/portal-notice-service";

const MS_PER_HOUR = 3_600_000;

declare global {
  var __portalSchedulerTimer: ReturnType<typeof setInterval> | undefined;
}

async function runPortalJobs() {
  try {
    const sent = await PortalNoticeService.run();
    if (sent.opened + sent.closing + sent.deadline > 0) logger.info("Portal notices sent", sent);
  } catch (error) {
    logger.error("Portal notices failed", { error: String(error) });
  }
}

// Looks once an hour for what the portal has to tell: a period that opened, one about to close, a deadline near. Each
// notice has a mark, so a second look at the same day sends nothing. The global guard keeps hot reload from starting a second timer.
export function startPortalScheduler() {
  if (isTestEnvironment()) return;
  clearInterval(globalThis.__portalSchedulerTimer);
  globalThis.__portalSchedulerTimer = setInterval(runPortalJobs, MS_PER_HOUR);
  void runPortalJobs();
}
