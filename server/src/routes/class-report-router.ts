import { Hono } from "hono";
import { ClassReportController } from "../controller/class-report-controller";
import { authMiddleware } from "../middleware/auth-middleware";
import { requireAnyPermission, requirePermission } from "../middleware/permission-middleware";
import { readLimiterMiddleware, writeLimiterMiddleware } from "../middleware/rate-limiter";
import { Permission } from "../permissions";
import type { AuthVariables } from "../type/hono-context";

export const classReportRouter = new Hono<{ Variables: AuthVariables }>();

// The reports of every class a reviewer works through: for whoever reviews at either stage.
classReportRouter.get("/queue", readLimiterMiddleware, authMiddleware, requireAnyPermission(Permission.REPORT_MANAGE, Permission.REPORT_APPROVE), (c) => ClassReportController.queue(c));

// The words a teacher keeps for each level, for the ones who write the reports.
classReportRouter.get("/texts", readLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_WRITE), (c) => ClassReportController.texts(c));
classReportRouter.get("/texts/subjects", readLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_WRITE), (c) => ClassReportController.textSubjects(c));
classReportRouter.put("/texts/:kind/:field/:level", writeLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_WRITE), (c) => ClassReportController.saveText(c));
classReportRouter.delete("/texts/:kind/:field/:level", writeLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_WRITE), (c) => ClassReportController.clearText(c));
