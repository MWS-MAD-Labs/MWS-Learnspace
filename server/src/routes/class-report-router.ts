import { Hono } from "hono";
import { ClassReportController } from "../controller/class-report-controller";
import { authMiddleware } from "../middleware/auth-middleware";
import { requireAnyPermission, requirePermission } from "../middleware/permission-middleware";
import { readLimiterMiddleware, writeLimiterMiddleware } from "../middleware/rate-limiter";
import { Permission } from "../permissions";
import type { AuthVariables } from "../type/hono-context";

export const classReportRouter = new Hono<{ Variables: AuthVariables }>();

// The reports of every class a reviewer works through: for whoever reviews at either stage.

// Several narratives approved together from the tracker; each is checked as a single approval, so who may approve is decided per narrative.
classReportRouter.post("/narratives/approve", writeLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_READ), (c) => ClassReportController.approveNarratives(c));

// Where each report of every class stands for a month: for whoever reviews at either stage.
classReportRouter.get("/tracker", readLimiterMiddleware, authMiddleware, requireAnyPermission(Permission.REPORT_MANAGE, Permission.REPORT_REVIEW, Permission.REPORT_APPROVE, Permission.REPORT_WRITE), (c) => ClassReportController.tracker(c));
classReportRouter.get("/waiting", readLimiterMiddleware, authMiddleware, requireAnyPermission(Permission.REPORT_MANAGE, Permission.REPORT_REVIEW, Permission.REPORT_APPROVE, Permission.REPORT_WRITE), (c) => ClassReportController.waiting(c));

// The words a teacher keeps for each level, for the ones who write the reports.
