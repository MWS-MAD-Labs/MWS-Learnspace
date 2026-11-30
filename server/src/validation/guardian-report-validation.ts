import { z } from "zod";
import { GuardianAuthMessage } from "../constants/guardian-auth";

const id = () => z.uuid(GuardianAuthMessage.INVALID_ID);

export class GuardianReportValidation {
  static readonly PARAMS = z.object({ id: id() }).strict();
  static readonly PHOTO_PARAMS = z.object({ id: id(), photo_id: id() }).strict();
  // `inline=1` has the PDF shown in the page of the guardian; without it the PDF is a file to keep.
  static readonly PDF_QUERY = z.object({ inline: z.literal("1").optional() }).strict();
  static readonly LIST_QUERY = z.object({ student_id: id().optional() }).strict();
}
