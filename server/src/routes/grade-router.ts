import { Hono } from "hono";
import { ClassReportController } from "../controller/class-report-controller";
import { authMiddleware } from "../middleware/auth-middleware";
import { requirePermission } from "../middleware/permission-middleware";
import { readLimiterMiddleware, writeLimiterMiddleware } from "../middleware/rate-limiter";
import { Permission } from "../permissions";
import type { AuthVariables } from "../type/hono-context";

export const gradeRouter = new Hono<{ Variables: AuthVariables }>();

const canUse = [authMiddleware, requirePermission(Permission.USE)] as const;

gradeRouter.get("/", readLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_MANAGE), (c) => ClassReportController.gradeSetup(c));

gradeRouter.get("/:id/subjects", readLimiterMiddleware, ...canUse, (c) => ClassReportController.gradeSubjects(c));

gradeRouter.put("/:id/subjects", writeLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_MANAGE), (c) => ClassReportController.setGradeSubjects(c));
