import { z } from "zod";
import { LIMITS } from "#lib/constants/limits.ts";

// Shape of GET /api/auth/me (docs/server/api-auth.md).
export const meSchema = z.object({
  id: z.string().min(1),
  full_name: z.string().min(1).max(LIMITS.MEMBER_NAME_MAX).nullable(),
  email: z.string().min(1).max(LIMITS.EMAIL_MAX),
  role: z.string().min(1).max(LIMITS.ROLE_MAX),
  permissions: z.array(z.string().max(LIMITS.PERMISSION_KEY_MAX)).max(LIMITS.PERMISSIONS_MAX),
  status: z.string().min(1),
  hub: z.object({
    home_url: z.url(),
    refresh_url: z.url(),
  }),
  expires_in: z.number().int().nonnegative(),
});

export const meResponseSchema = z.object({ data: meSchema });

export type Me = z.infer<typeof meSchema>;
