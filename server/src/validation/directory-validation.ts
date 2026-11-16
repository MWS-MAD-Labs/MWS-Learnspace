import { z } from "zod";
import { LIMITS } from "../constants/limits";

const wholeNumber = (min: number, max: number) =>
  z.string().regex(/^\d{1,9}$/).transform(Number).refine((value) => value >= min && value <= max);

const optionalId = z.uuid().optional();

export class DirectoryValidation {
  static readonly STUDENTS = z.object({
    search: z.string().trim().min(1).max(LIMITS.DIRECTORY_SEARCH_MAX).optional(),
    unit_id: optionalId,
    grade_id: optionalId,
    class_id: optionalId,
    page: wholeNumber(1, 1_000_000).default(1),
    size: wholeNumber(1, LIMITS.DIRECTORY_PAGE_SIZE_MAX).default(LIMITS.DIRECTORY_PAGE_SIZE_DEFAULT),
  }).strict();

  static readonly TEACHERS = z.object({
    search: z.string().trim().min(1).max(LIMITS.DIRECTORY_SEARCH_MAX).optional(),
    unit_id: optionalId,
    page: wholeNumber(1, 1_000_000).default(1),
    size: wholeNumber(1, LIMITS.DIRECTORY_PAGE_SIZE_MAX).default(LIMITS.DIRECTORY_PAGE_SIZE_DEFAULT),
  }).strict();
}

export type DirectoryStudentQuery = z.infer<typeof DirectoryValidation.STUDENTS>;
export type DirectoryTeacherQuery = z.infer<typeof DirectoryValidation.TEACHERS>;
