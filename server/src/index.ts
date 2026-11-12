import { web } from "./application/web";
import { startPlanScheduler } from "./jobs/plan-scheduler";
import { startPortalScheduler } from "./jobs/portal-scheduler";
import { startSyncScheduler } from "./jobs/sync-scheduler";
import { logger } from "./lib/logger";

const port = Number(process.env.PORT) || 3020;

startSyncScheduler();
startPortalScheduler();
startPlanScheduler();
logger.info(`Server running on port ${port}`);

export default {
  port,
  fetch: web.fetch,
};
