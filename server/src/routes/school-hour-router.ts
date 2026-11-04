import { Hono } from "hono";
import { SchoolHourController } from "../controller/school-hour-controller";
import { authMiddleware } from "../middleware/auth-middleware";
import { requirePermission } from "../middleware/permission-middleware";
import { readLimiterMiddleware, writeLimiterMiddleware } from "../middleware/rate-limiter";
import { Permission } from "../permissions";
import type { AuthVariables } from "../type/hono-context";

export const schoolHourRouter = new Hono<{ Variables: AuthVariables }>();

// Everyone signed in needs the list, for the clock. Changing it takes the right to manage attendance, like holidays.
const canManage = [authMiddleware, requirePermission(Permission.USE, Permission.ATTENDANCE_MANAGE)] as const;

schoolHourRouter.get("/", readLimiterMiddleware, authMiddleware, requirePermission(Permission.USE), (c) => SchoolHourController.list(c));
schoolHourRouter.post("/", writeLimiterMiddleware, ...canManage, (c) => SchoolHourController.create(c));
schoolHourRouter.put("/:id", writeLimiterMiddleware, ...canManage, (c) => SchoolHourController.update(c));
schoolHourRouter.delete("/:id", writeLimiterMiddleware, ...canManage, (c) => SchoolHourController.remove(c));
