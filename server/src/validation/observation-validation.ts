import { z } from "zod";
import { LIMITS } from "../constants/limits";
import { OBSERVATION_AUDIT_ALL, ObservationErrorMessage } from "../constants/observation";
import { SCHOOL_TIME_ZONE } from "../constants/attendance";
import { FedcRating, ObservationAction, ObservationStatus, ObservationType } from "../generated/prisma/client";
import { isWithinCalendarMonths, todayIn } from "../utils/date";
import { isoDate } from "./date-validation";

const id = () => z.uuid(ObservationErrorMessage.INVALID_ID);
const text = (max: number) => z.string().trim().min(1).max(max);
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .optional()
    .transform((value) => value || null);

const wholeNumber = (message: string, min: number, max: number) =>
  z
    .string()
    .regex(/^\d{1,9}$/, message)
    .transform(Number)
    .refine((value) => value >= min && value <= max, message);

const itemSchema = z
  .object({
    id: text(LIMITS.OBSERVATION_ITEM_ID_MAX),
    number: text(LIMITS.OBSERVATION_ITEM_NUMBER_MAX),
    text: text(LIMITS.OBSERVATION_ITEM_TEXT_MAX),
  })
  .strict();

const milestoneSchema = z
  .object({
    id: z.number().int().positive().max(LIMITS.OBSERVATION_MILESTONES_MAX * 100),
    title: text(LIMITS.OBSERVATION_MILESTONE_TITLE_MAX),
    items: z.array(itemSchema).min(1).max(LIMITS.OBSERVATION_ITEMS_PER_MILESTONE_MAX),
  })
  .strict();

// The questions of an FEDC instrument. The maximum points are worked out, never sent.
const fedcBody = z
  .object({ milestones: z.array(milestoneSchema).min(1).max(LIMITS.OBSERVATION_MILESTONES_MAX) })
  .strict()
  .superRefine((body, context) => {
    const milestoneIds = new Set<number>();
    const itemIds = new Set<string>();
    for (const milestone of body.milestones) {
      if (milestoneIds.has(milestone.id)) context.addIssue({ code: "custom", message: ObservationErrorMessage.DUPLICATE_MILESTONE });
      milestoneIds.add(milestone.id);
      for (const item of milestone.items) {
        if (itemIds.has(item.id)) context.addIssue({ code: "custom", message: ObservationErrorMessage.DUPLICATE_ITEM });
        itemIds.add(item.id);
      }
    }
  });

const answerSchema = z.object({ item_id: text(LIMITS.OBSERVATION_ITEM_ID_MAX), rating: z.enum(FedcRating) }).strict();

const answersBody = z
  .object({
    expected_version: z.number().int().min(0).max(1_000_000),
    observation_date: isoDate().refine((date) => date <= todayIn(SCHOOL_TIME_ZONE), ObservationErrorMessage.FUTURE_DATE),
    notes: optionalText(LIMITS.OBSERVATION_NOTES_MAX),
    responses: z.array(answerSchema).max(LIMITS.OBSERVATION_MILESTONES_MAX * LIMITS.OBSERVATION_ITEMS_PER_MILESTONE_MAX),
  })
  .strict();

export class ObservationValidation {
  // The summary takes no parameters, so any query string is a mistake.
  static readonly SUMMARY_QUERY = z.object({}).strict();

  static readonly PARAMS = z.object({ id: id() }).strict();

  static readonly DEFINITION = z
    .object({ key: text(LIMITS.OBSERVATION_KEY_MAX), type: z.enum(ObservationType), title: text(LIMITS.OBSERVATION_TITLE_MAX), body: fedcBody })
    .strict();

  static readonly DEFINITION_CHANGE = z.object({ title: text(LIMITS.OBSERVATION_TITLE_MAX), body: fedcBody }).strict();

  static readonly ASSIGN = z
    .object({
      student_id: id(),
      definition_id: id(),
      assigned_to_person_id: text(LIMITS.CENTRAL_ID_MAX),
      due_date: isoDate().refine((date) => date >= todayIn(SCHOOL_TIME_ZONE), ObservationErrorMessage.PAST_DUE_DATE),
      notes: optionalText(LIMITS.OBSERVATION_ASSIGNMENT_NOTES_MAX),
    })
    .strict();

  static readonly CANCEL = z.object({ reason: text(LIMITS.OBSERVATION_CANCEL_REASON_MAX) }).strict();

  static readonly ANSWERS = answersBody;

  // Days are school days in Jakarta, and no academic year is needed: the log spans years.
  static readonly AUDIT_QUERY = z
    .object({
      from: isoDate(),
      to: isoDate(),
      action: z.enum([OBSERVATION_AUDIT_ALL, ...Object.values(ObservationAction)], { error: ObservationErrorMessage.INVALID_ACTION }).default(OBSERVATION_AUDIT_ALL),
      search: z.string().trim().min(1).max(LIMITS.AUDIT_SEARCH_MAX).optional(),
      page: wholeNumber(ObservationErrorMessage.INVALID_PAGE, 1, 1_000_000).default(1),
      size: wholeNumber(ObservationErrorMessage.INVALID_PAGE_SIZE, 1, LIMITS.OBSERVATION_PAGE_SIZE_MAX).default(LIMITS.OBSERVATION_PAGE_SIZE_DEFAULT),
    })
    .strict()
    .refine((range) => range.from <= range.to, ObservationErrorMessage.RANGE_ORDER)
    .refine((range) => isWithinCalendarMonths(range.from, range.to, LIMITS.AUDIT_MONTHS_MAX), ObservationErrorMessage.RANGE_TOO_LONG);

  static readonly LIST_QUERY = z
    .object({
      status: z.enum(ObservationStatus, { error: ObservationErrorMessage.INVALID_STATUS }).optional(),
      student_id: id().optional(),
      assigned_to_person_id: text(LIMITS.CENTRAL_ID_MAX).optional(),
      page: wholeNumber(ObservationErrorMessage.INVALID_PAGE, 1, 1_000_000).default(1),
      size: wholeNumber(ObservationErrorMessage.INVALID_PAGE_SIZE, 1, LIMITS.OBSERVATION_PAGE_SIZE_MAX).default(LIMITS.OBSERVATION_PAGE_SIZE_DEFAULT),
    })
    .strict();
}

export type FedcDefinitionBody = z.infer<typeof fedcBody>;
export type DefinitionRequest = z.infer<typeof ObservationValidation.DEFINITION>;
export type DefinitionChangeRequest = z.infer<typeof ObservationValidation.DEFINITION_CHANGE>;
export type AssignRequest = z.infer<typeof ObservationValidation.ASSIGN>;
export type CancelRequest = z.infer<typeof ObservationValidation.CANCEL>;
export type AnswersRequest = z.infer<typeof ObservationValidation.ANSWERS>;
export type ObservationAuditQuery = z.infer<typeof ObservationValidation.AUDIT_QUERY>;
export type ObservationListQuery = z.infer<typeof ObservationValidation.LIST_QUERY>;
