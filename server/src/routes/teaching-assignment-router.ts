import { Hono } from "hono";
import { TeachingAssignmentController } from "../controller/teaching-assignment-controller";
import { authMiddleware } from "../middleware/auth-middleware";
import { requirePermission } from "../middleware/permission-middleware";
import { readLimiterMiddleware } from "../middleware/rate-limiter";
import { Permission } from "../permissions";
import type { AuthVariables } from "../type/hono-context";

export const teachingAssignmentRouter = new Hono<{ Variables: AuthVariables }>();

teachingAssignmentRouter.use("*", readLimiterMiddleware);

teachingAssignmentRouter.get("/me", authMiddleware, requirePermission(Permission.USE), (c) =>
  TeachingAssignmentController.listMine(c),
);
