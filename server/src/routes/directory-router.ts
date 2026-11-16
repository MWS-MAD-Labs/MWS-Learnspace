import { Hono } from "hono";
import { DirectoryController } from "../controller/directory-controller";
import { authMiddleware } from "../middleware/auth-middleware";
import { requirePermission } from "../middleware/permission-middleware";
import { readLimiterMiddleware } from "../middleware/rate-limiter";
import { Permission } from "../permissions";
import type { AuthVariables } from "../type/hono-context";

export const directoryRouter = new Hono<{ Variables: AuthVariables }>();
const canRead = [readLimiterMiddleware, authMiddleware, requirePermission(Permission.USE, Permission.DIRECTORY_READ)] as const;

directoryRouter.get("/students", ...canRead, (c) => DirectoryController.students(c));
directoryRouter.get("/teachers", ...canRead, (c) => DirectoryController.teachers(c));
