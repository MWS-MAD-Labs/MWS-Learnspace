import { Hono } from "hono";
import { AcademicYearController } from "../controller/academic-year-controller";
import { authMiddleware } from "../middleware/auth-middleware";
import { requirePermission } from "../middleware/permission-middleware";
import { readLimiterMiddleware } from "../middleware/rate-limiter";
import { Permission } from "../permissions";
import type { AuthVariables } from "../type/hono-context";

export const academicYearRouter = new Hono<{ Variables: AuthVariables }>();

academicYearRouter.use("*", readLimiterMiddleware);

academicYearRouter.get("/", authMiddleware, requirePermission(Permission.USE), (c) => AcademicYearController.list(c));
