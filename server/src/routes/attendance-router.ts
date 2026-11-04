import { Hono } from "hono";
import { AttendanceController } from "../controller/attendance-controller";
import { authMiddleware } from "../middleware/auth-middleware";
import { requirePermission } from "../middleware/permission-middleware";
import { readLimiterMiddleware, writeLimiterMiddleware } from "../middleware/rate-limiter";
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

// Corrections of submitted attendance. Anyone signed in may ask about their own requests; deciding takes
// attendance.approve, and the service limits it to the unit of the class.
attendanceRouter.get("/corrections", readLimiterMiddleware, authMiddleware, requirePermission(Permission.USE), (c) =>
  AttendanceController.listCorrections(c),
);

attendanceRouter.get("/corrections/counts", readLimiterMiddleware, authMiddleware, requirePermission(Permission.USE), (c) =>
  AttendanceController.correctionCounts(c),
);

attendanceRouter.post("/corrections/seen", writeLimiterMiddleware, authMiddleware, requirePermission(Permission.USE), (c) =>
  AttendanceController.markCorrectionsSeen(c),
);

attendanceRouter.post("/corrections/:id/cancel", writeLimiterMiddleware, authMiddleware, requirePermission(Permission.USE), (c) =>
  AttendanceController.cancelCorrection(c),
);

attendanceRouter.post(
  "/corrections/:id/approve",
  writeLimiterMiddleware,
  authMiddleware,
  requirePermission(Permission.USE, Permission.ATTENDANCE_APPROVE),
  (c) => AttendanceController.approveCorrection(c),
);

attendanceRouter.post(
  "/corrections/:id/reject",
  writeLimiterMiddleware,
  authMiddleware,
  requirePermission(Permission.USE, Permission.ATTENDANCE_APPROVE),
  (c) => AttendanceController.rejectCorrection(c),
);
