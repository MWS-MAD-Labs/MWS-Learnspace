import { Hono } from "hono";
import { UserNotificationController } from "../controller/user-notification-controller";
import { authMiddleware } from "../middleware/auth-middleware";
import { requirePermission } from "../middleware/permission-middleware";
import { readLimiterMiddleware, writeLimiterMiddleware } from "../middleware/rate-limiter";
import { Permission } from "../permissions";
import type { AuthVariables } from "../type/hono-context";

export const userNotificationRouter = new Hono<{ Variables: AuthVariables }>();

userNotificationRouter.get("/", readLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_READ), UserNotificationController.list);
userNotificationRouter.get("/report-attention", readLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_READ), UserNotificationController.attention);
userNotificationRouter.get("/classes/:class_id/attention", readLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_READ), UserNotificationController.classAttention);
userNotificationRouter.post("/read-report", writeLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_READ), UserNotificationController.readReport);
userNotificationRouter.post("/read-all", writeLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_READ), UserNotificationController.readAll);
