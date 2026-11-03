import type { Context, Next } from "hono";
import { AuthService } from "../service/auth-service";
import type { AuthVariables } from "../type/hono-context";

export const authMiddleware = async (c: Context<{ Variables: AuthVariables }>, next: Next) => {
  c.set("principal", await AuthService.authenticate(c.req.header("cookie")));
  await next();
};
