import { z } from "zod";
import { IepErrorMessage } from "../constants/iep";
import { LIMITS } from "../constants/limits";
import { isoDate } from "./date-validation";

const week = () => isoDate(IepErrorMessage.INVALID_WEEK);
const id = () => z.uuid(IepErrorMessage.INVALID_ID);
const key = () => z.string().regex(/^[0-9a-f]{64}$/, IepErrorMessage.INVALID_ID);
const students = () => z.array(id()).min(1).max(LIMITS.IEP_WEEK_PHOTO_STUDENTS_MAX).refine((ids) => new Set(ids).size === ids.length, IepErrorMessage.INVALID_ID);

export class IepWeekPhotoValidation {
  static readonly QUERY = z.object({ week_starting: week() }).strict();
  // The text fields of the upload form: students come as repeated fields.
  static readonly UPLOAD = z.object({ week_starting: week(), student_ids: students() }).strict();
  static readonly STUDENTS = z.object({ week_starting: week(), key: key(), student_ids: students() }).strict();
  static readonly REMOVE = z.object({ week_starting: week(), key: key() }).strict();
}

export type IepWeekPhotoUploadRequest = z.infer<typeof IepWeekPhotoValidation.UPLOAD>;
export type IepWeekPhotoStudentsRequest = z.infer<typeof IepWeekPhotoValidation.STUDENTS>;
export type IepWeekPhotoRemoveQuery = z.infer<typeof IepWeekPhotoValidation.REMOVE>;
