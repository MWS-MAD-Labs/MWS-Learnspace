import { z } from "zod";
import { IepErrorMessage } from "../constants/iep";

// The text fields of the upload form; the file itself is checked by the service, from its bytes.
export class IepAttachmentValidation {
  static readonly UPLOAD = z
    .object({
      week_starting: z.string({ error: IepErrorMessage.INVALID_DATE }).regex(/^\d{4}-\d{2}-\d{2}$/, IepErrorMessage.INVALID_DATE),
      consent: z.literal("true", { error: IepErrorMessage.ATTACHMENT_CONSENT }),
    })
    .strict();
}

export type IepAttachmentUploadRequest = z.infer<typeof IepAttachmentValidation.UPLOAD>;
