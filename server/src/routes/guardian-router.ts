import { Hono } from "hono";
import { GuardianReportController } from "../controller/guardian-report-controller";
import { guardianAuthMiddleware } from "../middleware/guardian-auth-middleware";
import { readLimiterMiddleware, writeLimiterMiddleware } from "../middleware/rate-limiter";
import type { GuardianVariables } from "../type/guardian-context";

// What a signed-in guardian can see: the published reports of their own children.
export const guardianRouter = new Hono<{ Variables: GuardianVariables }>();

guardianRouter.use("*", guardianAuthMiddleware);

guardianRouter.get("/reports", readLimiterMiddleware, (c) => GuardianReportController.list(c));
guardianRouter.get("/reports/:id", readLimiterMiddleware, (c) => GuardianReportController.get(c));
guardianRouter.get("/reports/:id/pdf", readLimiterMiddleware, (c) => GuardianReportController.pdf(c));
guardianRouter.get("/reports/:id/photos/:photo_id", readLimiterMiddleware, (c) => GuardianReportController.photo(c));
guardianRouter.post("/reports/:id/acknowledge", writeLimiterMiddleware, (c) => GuardianReportController.acknowledge(c));
