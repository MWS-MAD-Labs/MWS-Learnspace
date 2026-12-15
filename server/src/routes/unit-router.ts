import { Hono } from "hono";
import { ClassReportController } from "../controller/class-report-controller";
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
// The names of the levels of a subject scale (Beginner, Exploring) in a unit.
unitRouter.put("/:id/scale-levels", writeLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_MANAGE), (c) => ReviewChainController.setSubjectScale(c));
// The scale of subjects for every grade of the unit at once.
unitRouter.put("/:id/subject-scales", writeLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_MANAGE), (c) => ClassReportController.setUnitScales(c));
unitRouter.get("/:id/review-candidates", authMiddleware, requirePermission(Permission.REPORT_MANAGE), (c) => ReviewChainController.candidates(c));
