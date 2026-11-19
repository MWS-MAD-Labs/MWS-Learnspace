import { z } from "zod";
import { LIMITS } from "../constants/limits";
import { RosterErrorMessage, SortOrder, StudentSort, StudentStatus } from "../constants/roster";
import { Gender } from "../generated/prisma/client";

const wholeNumber = (message: string, min: number, max: number) =>
  z
    .string()
    .regex(/^\d{1,9}$/, message)
    .transform(Number)
    .refine((value) => value >= min && value <= max, message);

// The query of a student list: search, gender, status (active unless asked otherwise), sort by NIS, and a page.
export class RosterValidation {
  static readonly FIELDS = {
    search: z.string().trim().max(LIMITS.ROSTER_SEARCH_MAX).optional(),
    gender: z.enum(Gender, { error: RosterErrorMessage.INVALID_GENDER }).optional(),
    status: z.enum(StudentStatus, { error: RosterErrorMessage.INVALID_STATUS }).optional(),
    sort: z.enum(StudentSort, { error: RosterErrorMessage.INVALID_SORT }).optional(),
    order: z.enum(SortOrder, { error: RosterErrorMessage.INVALID_ORDER }).default(SortOrder.ASC),
    page: wholeNumber(RosterErrorMessage.INVALID_PAGE, 1, 1_000_000).default(1),
    size: wholeNumber(RosterErrorMessage.INVALID_PAGE_SIZE, 1, LIMITS.ROSTER_PAGE_SIZE_MAX).default(LIMITS.ROSTER_PAGE_SIZE_DEFAULT),
  };

  static readonly QUERY = z.object(RosterValidation.FIELDS).strict();
}

export type RosterQuery = z.infer<typeof RosterValidation.QUERY>;
