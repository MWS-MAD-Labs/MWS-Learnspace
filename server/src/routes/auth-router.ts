import { Hono } from "hono";
import { AuthController } from "../controller/auth-controller";
import { authMiddleware } from "../middleware/auth-middleware";
import { readLimiterMiddleware } from "../middleware/rate-limiter";
import type { AuthVariables } from "../type/hono-context";

export const authRouter = new Hono<{ Variables: AuthVariables }>();

authRouter.use("*", readLimiterMiddleware);

authRouter.get("/sso", (c) => AuthController.sso(c));
authRouter.get("/me", authMiddleware, (c) => AuthController.me(c));
