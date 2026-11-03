import type { Context, Next } from "hono";
import { AuthErrorMessage } from "../constants/auth";
import { ResponseError } from "../error/response-error";
import type { Permission } from "../permissions";
import type { AuthVariables } from "../type/hono-context";

// Runs after authMiddleware. The user needs at least one of the listed permissions.
export const requireAnyPermission =
  (...accepted: Permission[]) =>
  async (c: Context<{ Variables: AuthVariables }>, next: Next) => {
    const granted = c.get("principal").user.permissions;
    if (!accepted.some((permission) => granted.includes(permission))) {
      throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
    }
    await next();
  };

// Runs after authMiddleware. The user needs every listed permission.
export const requirePermission =
  (...required: Permission[]) =>
  async (c: Context<{ Variables: AuthVariables }>, next: Next) => {
    const granted = c.get("principal").user.permissions;
    if (!required.every((permission) => granted.includes(permission))) {
      throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
    }
    await next();
  };
