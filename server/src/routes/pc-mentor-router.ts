import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { ClassReportErrorMessage } from "../constants/class-report";
import { LIMITS } from "../constants/limits";
import { PcMentorController } from "../controller/pc-mentor-controller";
import { authMiddleware } from "../middleware/auth-middleware";
import { requirePermission } from "../middleware/permission-middleware";
import { readLimiterMiddleware, writeLimiterMiddleware } from "../middleware/rate-limiter";
import { Permission } from "../permissions";
import type { AuthVariables } from "../type/hono-context";

// The mentor of a PC room writes the Passion part of the report of the students of the room. Who is a mentor is decided in the service, from Central.
export const pcMentorRouter = new Hono<{ Variables: AuthVariables }>();

pcMentorRouter.get("/students", readLimiterMiddleware, authMiddleware, requirePermission(Permission.PC_MENTOR), (c) => PcMentorController.students(c));
pcMentorRouter.get("/students/:student_id/monthly/:month", readLimiterMiddleware, authMiddleware, requirePermission(Permission.PC_MENTOR), (c) => PcMentorController.monthly(c));
pcMentorRouter.put("/students/:student_id/monthly/:month/subjects/:subject_id", writeLimiterMiddleware, authMiddleware, requirePermission(Permission.PC_MENTOR), (c) => PcMentorController.saveMonthly(c));
pcMentorRouter.get("/students/:student_id/:period/:semester_id", readLimiterMiddleware, authMiddleware, requirePermission(Permission.PC_MENTOR), (c) => PcMentorController.period(c));
pcMentorRouter.put("/students/:student_id/:period/:semester_id/activities/:subject_id", writeLimiterMiddleware, authMiddleware, requirePermission(Permission.PC_MENTOR), (c) => PcMentorController.savePeriod(c));
const ACTIVITY = "/students/:student_id/:period/:semester_id/activities/:subject_id";
pcMentorRouter.post(
  `${ACTIVITY}/photos`,
  writeLimiterMiddleware,
  bodyLimit({ maxSize: LIMITS.IEP_ATTACHMENT_BYTES_MAX + 16 * 1024, onError: (c) => c.json({ errors: ClassReportErrorMessage.PHOTO_TOO_BIG }, 413) }),
  authMiddleware, requirePermission(Permission.PC_MENTOR),
  (c) => PcMentorController.addPhoto(c),
);
pcMentorRouter.delete(`${ACTIVITY}/photos/:photo_id`, writeLimiterMiddleware, authMiddleware, requirePermission(Permission.PC_MENTOR), (c) => PcMentorController.removePhoto(c));
pcMentorRouter.get(`${ACTIVITY}/photos/:photo_id`, readLimiterMiddleware, authMiddleware, requirePermission(Permission.PC_MENTOR), (c) => PcMentorController.photo(c));
