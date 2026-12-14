import { Hono } from "hono";
import { GuardianAuthController } from "../controller/guardian-auth-controller";
import { guardianAuthMiddleware } from "../middleware/guardian-auth-middleware";
import { authLimiterMiddleware, readLimiterMiddleware, writeLimiterMiddleware } from "../middleware/rate-limiter";
import type { GuardianVariables } from "../type/guardian-context";

export const guardianAuthRouter = new Hono<{ Variables: GuardianVariables }>();

guardianAuthRouter.get("/portal-status", readLimiterMiddleware, (c) => GuardianAuthController.portalStatus(c));
guardianAuthRouter.post("/code", authLimiterMiddleware, (c) => GuardianAuthController.requestCode(c));
guardianAuthRouter.post("/verify", writeLimiterMiddleware, (c) => GuardianAuthController.verify(c));
guardianAuthRouter.post("/link", authLimiterMiddleware, (c) => GuardianAuthController.signInWithLink(c));
guardianAuthRouter.post("/logout", writeLimiterMiddleware, (c) => GuardianAuthController.logout(c));
guardianAuthRouter.get("/me", readLimiterMiddleware, guardianAuthMiddleware, (c) => GuardianAuthController.me(c));
