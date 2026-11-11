import { web } from "./application/web";
import { startPortalScheduler } from "./jobs/portal-scheduler";
import { startSyncScheduler } from "./jobs/sync-scheduler";
import { logger } from "./lib/logger";

const port = Number(process.env.PORT) || 3020;

startSyncScheduler();
startPortalScheduler();
logger.info(`Server running on port ${port}`);

export default {
  port,
  fetch: web.fetch,
};
