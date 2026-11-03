import { Hono } from "hono";
import { HolidayController } from "../controller/holiday-controller";
import { authMiddleware } from "../middleware/auth-middleware";
import { requirePermission } from "../middleware/permission-middleware";
import { readLimiterMiddleware, writeLimiterMiddleware } from "../middleware/rate-limiter";
import { Permission } from "../permissions";
import type { AuthVariables } from "../type/hono-context";

export const holidayRouter = new Hono<{ Variables: AuthVariables }>();

// Everyone signed in needs the list, for the calendar. Changing it takes the right to manage attendance.
const canManage = [authMiddleware, requirePermission(Permission.USE, Permission.ATTENDANCE_MANAGE)] as const;

holidayRouter.get("/", readLimiterMiddleware, authMiddleware, requirePermission(Permission.USE), (c) => HolidayController.list(c));
holidayRouter.post("/", writeLimiterMiddleware, ...canManage, (c) => HolidayController.create(c));
holidayRouter.put("/:id", writeLimiterMiddleware, ...canManage, (c) => HolidayController.update(c));
holidayRouter.delete("/:id", writeLimiterMiddleware, ...canManage, (c) => HolidayController.remove(c));
