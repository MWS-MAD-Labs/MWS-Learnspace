import { Hono } from "hono";
import { SubjectController } from "../controller/subject-controller";
import { authMiddleware } from "../middleware/auth-middleware";
import { requirePermission } from "../middleware/permission-middleware";
import { readLimiterMiddleware, writeLimiterMiddleware } from "../middleware/rate-limiter";
import { Permission } from "../permissions";
import type { AuthVariables } from "../type/hono-context";

export const subjectRouter = new Hono<{ Variables: AuthVariables }>();

subjectRouter.use("*", readLimiterMiddleware);

subjectRouter.get("/", authMiddleware, requirePermission(Permission.USE), (c) => SubjectController.list(c));

// The subject in the address is merged into the one in the body, which stays.
subjectRouter.post("/:id/merge", writeLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_MANAGE), (c) => SubjectController.merge(c));
subjectRouter.put("/:id/by-religion", writeLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_MANAGE), (c) => SubjectController.setByReligion(c));
