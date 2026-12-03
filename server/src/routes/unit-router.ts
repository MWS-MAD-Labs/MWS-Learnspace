import { Hono } from "hono";
import { ReviewChainController } from "../controller/review-chain-controller";
import { authMiddleware } from "../middleware/auth-middleware";
import { requirePermission } from "../middleware/permission-middleware";
import { writeLimiterMiddleware } from "../middleware/rate-limiter";
import { Permission } from "../permissions";
import type { AuthVariables } from "../type/hono-context";

export const unitRouter = new Hono<{ Variables: AuthVariables }>();

// The stages of the review of the narratives of a unit; the setup of the grades reads them.
unitRouter.put("/:id/review-chain", writeLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_MANAGE), (c) => ReviewChainController.set(c));
