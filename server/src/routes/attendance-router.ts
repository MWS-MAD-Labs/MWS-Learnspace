import { Hono } from "hono";
import { AttendanceController } from "../controller/attendance-controller";
import { authMiddleware } from "../middleware/auth-middleware";
import { requirePermission } from "../middleware/permission-middleware";
import { readLimiterMiddleware } from "../middleware/rate-limiter";
import { Permission } from "../permissions";
import type { AuthVariables } from "../type/hono-context";

export const attendanceRouter = new Hono<{ Variables: AuthVariables }>();

// Open to everyone with access: attendance.read widens it from the own classes to the unit scope.
attendanceRouter.get(
  "/overview",
  readLimiterMiddleware,
  authMiddleware,
  requirePermission(Permission.USE),
  (c) => AttendanceController.overview(c),
);

// The log names people and gives their reasons, so it has its own permission. Central decides who holds it.
attendanceRouter.get(
  "/audit",
  readLimiterMiddleware,
  authMiddleware,
  requirePermission(Permission.USE, Permission.AUDIT_READ),
  (c) => AttendanceController.audit(c),
);
