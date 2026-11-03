import { web } from "./application/web";
import { startSyncScheduler } from "./jobs/sync-scheduler";
import { logger } from "./lib/logger";

const port = Number(process.env.PORT) || 3020;

startSyncScheduler();
logger.info(`Server running on port ${port}`);

export default {
  port,
  fetch: web.fetch,
};
