import { Hono } from "hono";
import { ReviewChainController } from "../controller/review-chain-controller";
import { authMiddleware } from "../middleware/auth-middleware";
import { requirePermission } from "../middleware/permission-middleware";
import { writeLimiterMiddleware } from "../middleware/rate-limiter";
import { Permission } from "../permissions";
import type { AuthVariables } from "../type/hono-context";

export const unitRouter = new Hono<{ Variables: AuthVariables }>();

// The phases of the review of the narratives of a unit and the people who can review; the setup of the grades reads them.
unitRouter.put("/:id/review-chain", writeLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_MANAGE), (c) => ReviewChainController.set(c));
// The names of the levels of the narrative of a unit, for one kind of report.
unitRouter.put("/:id/report-scale", writeLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_MANAGE), (c) => ReviewChainController.setScale(c));
unitRouter.get("/:id/review-candidates", authMiddleware, requirePermission(Permission.REPORT_MANAGE), (c) => ReviewChainController.candidates(c));
