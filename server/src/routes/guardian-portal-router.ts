import { Hono } from "hono";
import { GuardianPortalController } from "../controller/guardian-portal-controller";
import { authMiddleware } from "../middleware/auth-middleware";
import { requirePermission } from "../middleware/permission-middleware";
import { readLimiterMiddleware, writeLimiterMiddleware } from "../middleware/rate-limiter";
import { Permission } from "../permissions";
import type { AuthVariables } from "../type/hono-context";

// The hours and limits of the family portal, set by staff.
export const guardianPortalRouter = new Hono<{ Variables: AuthVariables }>();

guardianPortalRouter.get("/", readLimiterMiddleware, authMiddleware, requirePermission(Permission.USE, Permission.GUARDIAN_READ), (c) => GuardianPortalController.get(c));
guardianPortalRouter.put("/", writeLimiterMiddleware, authMiddleware, requirePermission(Permission.USE, Permission.GUARDIAN_MANAGE), (c) => GuardianPortalController.update(c));
