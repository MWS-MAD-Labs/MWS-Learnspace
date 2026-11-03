import { Hono } from "hono";
import { SupportStudentController } from "../controller/support-student-controller";
import { authMiddleware } from "../middleware/auth-middleware";
import { requirePermission } from "../middleware/permission-middleware";
import { readLimiterMiddleware } from "../middleware/rate-limiter";
import { Permission } from "../permissions";
import type { AuthVariables } from "../type/hono-context";

export const supportStudentRouter = new Hono<{ Variables: AuthVariables }>();

supportStudentRouter.use("*", readLimiterMiddleware);

supportStudentRouter.get("/me", authMiddleware, requirePermission(Permission.USE), (c) =>
  SupportStudentController.listMine(c),
);
