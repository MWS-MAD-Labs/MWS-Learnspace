import { z } from "zod";
import { IepErrorMessage } from "../constants/iep";
import { LIMITS } from "../constants/limits";
import { parseIsoDate } from "../utils/date";
import { isoDate } from "./date-validation";

const id = () => z.uuid(IepErrorMessage.INVALID_ID);
const text = (max: number) => z.string().trim().min(1).max(max);
const context = () => text(LIMITS.IEP_EVIDENCE_CONTEXT_MAX).nullable().optional().transform((value) => value ?? null);

const MONDAY = 1;
const week = () => isoDate(IepErrorMessage.INVALID_WEEK).refine((value) => parseIsoDate(value).getUTCDay() === MONDAY, { error: IepErrorMessage.INVALID_WEEK });

const wholeNumber = (message: string, min: number, max: number) =>
  z
    .string()
    .regex(/^\d{1,9}$/, message)
    .transform(Number)
    .refine((value) => value >= min && value <= max, message);

const entry = z
  .object({
    goal_id: id(),
    expected_goal_lifecycle_version: z.number().int().positive(),
    score: z.number({ error: IepErrorMessage.INVALID_SCORE }).int({ error: IepErrorMessage.INVALID_SCORE }).min(LIMITS.IEP_SCORE_MIN, IepErrorMessage.INVALID_SCORE).max(LIMITS.IEP_SCORE_MAX, IepErrorMessage.INVALID_SCORE),
    achievement_confirmed: z.boolean().default(false),
    strategy_support: text(LIMITS.IEP_EVIDENCE_TEXT_MAX),
    response_outcome: text(LIMITS.IEP_EVIDENCE_OUTCOME_MAX),
    strengths: text(LIMITS.IEP_EVIDENCE_TEXT_MAX),
    support_needs: text(LIMITS.IEP_EVIDENCE_TEXT_MAX),
    home_school_connection: text(LIMITS.IEP_EVIDENCE_TEXT_MAX),
    activity: context(),
    setting: context(),
    frequency: context(),
  })
  .strict()
  .refine((value) => !value.achievement_confirmed || value.score >= LIMITS.IEP_ACHIEVED_SCORE_MIN, {
    error: IepErrorMessage.ACHIEVEMENT_SCORE,
    path: ["achievement_confirmed"],
  });

const entries = z
  .array(entry)
  .max(LIMITS.IEP_EVIDENCE_ENTRIES_MAX)
  .refine((items) => new Set(items.map((item) => item.goal_id)).size === items.length, { error: IepErrorMessage.DUPLICATE_GOAL_ENTRY });

export class IepEvidenceValidation {
  static readonly WEEK_QUERY = z.object({ week_starting: week() }).strict();

  static readonly DISCARD_QUERY = z.object({ week_starting: week(), expected_version: wholeNumber(IepErrorMessage.INVALID_VERSION, 1, 1_000_000) }).strict();

  static readonly WEEKS_QUERY = z
    .object({
      page: wholeNumber(IepErrorMessage.INVALID_PAGE, 1, 1_000_000).default(1),
      size: wholeNumber(IepErrorMessage.INVALID_WEEKS_SIZE, 1, LIMITS.IEP_WEEKS_SIZE_MAX).default(LIMITS.IEP_WEEKS_SIZE_DEFAULT),
    })
    .strict();

  static readonly SAVE = z.object({ week_starting: week(), expected_version: z.number().int().min(0), entries }).strict();

  static readonly SUBMIT = z
    .object({ week_starting: week(), expected_version: z.number().int().positive(), entries: entries.min(1, IepErrorMessage.EVIDENCE_NEEDS_ENTRY) })
    .strict();

  static readonly REOPEN = z
    .object({
      week_starting: week(),
      expected_version: z.number().int().positive(),
      reason: z.string().trim().min(1, IepErrorMessage.REASON_REQUIRED).max(LIMITS.IEP_REASON_MAX),
      confirmed: z.literal(true, { error: IepErrorMessage.CONFIRM_REQUIRED }),
    })
    .strict();
}

export type IepEvidenceEntryRequest = z.infer<typeof entry>;
export type IepEvidenceWeekQuery = z.infer<typeof IepEvidenceValidation.WEEK_QUERY>;
export type IepEvidenceWeeksQuery = z.infer<typeof IepEvidenceValidation.WEEKS_QUERY>;
export type IepEvidenceSaveRequest = z.infer<typeof IepEvidenceValidation.SAVE>;
export type IepEvidenceSubmitRequest = z.infer<typeof IepEvidenceValidation.SUBMIT>;
export type IepEvidenceDiscardQuery = z.infer<typeof IepEvidenceValidation.DISCARD_QUERY>;
export type IepEvidenceReopenRequest = z.infer<typeof IepEvidenceValidation.REOPEN>;
