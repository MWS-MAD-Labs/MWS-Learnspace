import { web } from "./application/web";
import { startPlanScheduler } from "./jobs/plan-scheduler";
import { startPortalScheduler } from "./jobs/portal-scheduler";
import { startSyncScheduler } from "./jobs/sync-scheduler";
import { logger } from "./lib/logger";
import { prepareMediaStorage } from "./lib/media-storage";

const port = Number(process.env.PORT) || 3020;

await prepareMediaStorage();
startSyncScheduler();
startPortalScheduler();
startPlanScheduler();
logger.info(`Server running on port ${port}`);

export default {
  port,
  fetch: web.fetch,
};
