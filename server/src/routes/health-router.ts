import { Hono } from "hono";
import { HealthController } from "../controller/health-controller";
import { readLimiterMiddleware } from "../middleware/rate-limiter";

export const healthRouter = new Hono();

healthRouter.use("*", readLimiterMiddleware);

healthRouter.get("/", (c) => HealthController.check(c));
