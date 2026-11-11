import { Hono } from "hono";
import { GuardianPortalController } from "../controller/guardian-portal-controller";
import { authMiddleware } from "../middleware/auth-middleware";
import { requirePermission } from "../middleware/permission-middleware";
import { readLimiterMiddleware, writeLimiterMiddleware } from "../middleware/rate-limiter";
import { Permission } from "../permissions";
import type { AuthVariables } from "../type/hono-context";

// The setting of the family portal and the periods in which it opens, set by staff.
export const guardianPortalRouter = new Hono<{ Variables: AuthVariables }>();

const canRead = [authMiddleware, requirePermission(Permission.USE, Permission.GUARDIAN_READ)] as const;
const canManage = [authMiddleware, requirePermission(Permission.USE, Permission.GUARDIAN_MANAGE)] as const;

guardianPortalRouter.get("/", readLimiterMiddleware, ...canRead, (c) => GuardianPortalController.get(c));
guardianPortalRouter.put("/", writeLimiterMiddleware, ...canManage, (c) => GuardianPortalController.update(c));
guardianPortalRouter.get("/periods", readLimiterMiddleware, ...canRead, (c) => GuardianPortalController.periods(c));
guardianPortalRouter.post("/periods", writeLimiterMiddleware, ...canManage, (c) => GuardianPortalController.addPeriod(c));
guardianPortalRouter.put("/periods/:id", writeLimiterMiddleware, ...canManage, (c) => GuardianPortalController.changePeriod(c));
guardianPortalRouter.delete("/periods/:id", writeLimiterMiddleware, ...canManage, (c) => GuardianPortalController.removePeriod(c));
