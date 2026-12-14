import { z } from "zod";
import { LIMITS } from "../constants/limits";

const email = z.string().trim().toLowerCase().pipe(z.email().max(LIMITS.EMAIL_MAX));

export class GuardianAuthValidation {
  static readonly LINK_REQUEST = z.object({ email }).strict();

  static readonly LINK = z.object({ token: z.string().length(LIMITS.GUARDIAN_LINK_TOKEN_LENGTH).regex(/^[A-Za-z0-9_-]+$/) }).strict();
}

export type GuardianLinkRequestRequest = z.infer<typeof GuardianAuthValidation.LINK_REQUEST>;
export type GuardianLinkRequest = z.infer<typeof GuardianAuthValidation.LINK>;
