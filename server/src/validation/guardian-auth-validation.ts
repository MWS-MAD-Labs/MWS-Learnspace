import { z } from "zod";
import { LIMITS } from "../constants/limits";

const email = z.string().trim().toLowerCase().pipe(z.email().max(LIMITS.EMAIL_MAX));

export class GuardianAuthValidation {
  static readonly REQUEST_CODE = z.object({ email }).strict();

  static readonly VERIFY = z
    .object({
      email,
      code: z.string().trim().regex(new RegExp(`^\\d{${LIMITS.GUARDIAN_CODE_LENGTH}}$`)),
    })
    .strict();

  static readonly LINK = z.object({ token: z.string().length(LIMITS.GUARDIAN_LINK_TOKEN_LENGTH).regex(/^[A-Za-z0-9_-]+$/) }).strict();
}

export type GuardianRequestCodeRequest = z.infer<typeof GuardianAuthValidation.REQUEST_CODE>;
export type GuardianVerifyRequest = z.infer<typeof GuardianAuthValidation.VERIFY>;
export type GuardianLinkRequest = z.infer<typeof GuardianAuthValidation.LINK>;
