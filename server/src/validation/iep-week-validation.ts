import { z } from "zod";
import { IepErrorMessage } from "../constants/iep";

const date = () => z.string({ error: IepErrorMessage.INVALID_DATE }).regex(/^\d{4}-\d{2}-\d{2}$/, IepErrorMessage.INVALID_DATE);

export class IepWeekValidation {
  static readonly LIST_QUERY = z.object({ semester_id: z.uuid(IepErrorMessage.INVALID_ID).optional() }).strict();

  static readonly UPDATE = z.object({ start_date: date(), end_date: date() }).strict();
}

export type IepWeekListQuery = z.infer<typeof IepWeekValidation.LIST_QUERY>;
export type IepWeekUpdateRequest = z.infer<typeof IepWeekValidation.UPDATE>;
