import { z } from "zod";
import { IepErrorMessage } from "../constants/iep";
import { LIMITS } from "../constants/limits";
import { isoDate } from "./date-validation";

const id = () => z.uuid(IepErrorMessage.INVALID_ID);
const text = (max: number) => z.string().trim().min(1).max(max);
// What was seen of the whole week: free text that may stay empty in a draft, a note only the staff read, and points for the home.
const weekText = () => z.string().trim().max(LIMITS.IEP_EVIDENCE_TEXT_MAX).default("");
const specialNote = () => z.string().trim().max(LIMITS.IEP_EVIDENCE_TEXT_MAX).nullable().optional().transform((value) => (value ? value : null));
const homePoints = () =>
  z
    .array(text(LIMITS.IEP_HOME_POINT_MAX).refine((point) => !/[\r\n]/.test(point), IepErrorMessage.POINT_ONE_LINE))
    .max(LIMITS.IEP_POINTS_MAX)
    .default([]);
const weekNotes = {
  strengths: weekText(),
  challenges: weekText(),
  special_note: specialNote(),
  home_school_points: homePoints(),
};

// A week is one of the weeks of the plan (four a month, the first of a month starts on its first day), so it can start on any day.
const week = () => isoDate(IepErrorMessage.INVALID_WEEK);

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

// Scores of a week for many goals at once, one per goal; the client groups the students of a goal by score.
const scoreOf = z.number({ error: IepErrorMessage.INVALID_SCORE }).int({ error: IepErrorMessage.INVALID_SCORE }).min(LIMITS.IEP_SCORE_MIN, IepErrorMessage.INVALID_SCORE).max(LIMITS.IEP_SCORE_MAX, IepErrorMessage.INVALID_SCORE);

// The words about the week for one group of students; #N is the nickname.
const narrativeGroup = z
  .object({
    key: z.string().trim().min(1).max(64),
    is_rest: z.boolean().default(false),
    student_ids: z.array(id()).max(LIMITS.IEP_PAGE_SIZE_MAX * 10).default([]),
    response_outcome: z.string().trim().max(LIMITS.IEP_EVIDENCE_OUTCOME_MAX).default(""),
    strengths: weekText(),
    challenges: weekText(),
    special_note: specialNote(),
    home_school_points: homePoints(),
    // Written in the last week of the month only: for the monthly report.
    observation: z.string().trim().max(LIMITS.IEP_NARRATIVE_MAX).default(""),
    recommendations: z.array(text(LIMITS.IEP_RECOMMENDATION_MAX).refine((point) => !/[\r\n]/.test(point), IepErrorMessage.POINT_ONE_LINE)).max(LIMITS.IEP_RECOMMENDATIONS_MAX).default([]),
  })
  .strict();

export class IepEvidenceValidation {
  static readonly NARRATIVE = z
    .object({
      week_starting: week(),
      expected_version: z.number().int().min(0),
      groups: z.array(narrativeGroup).min(1).max(LIMITS.IEP_PLAN_BOARD_GROUPS_MAX),
    })
    .strict()
    .superRefine((value, context) => {
      const named = value.groups.flatMap((group) => group.student_ids);
      if (new Set(named).size !== named.length) context.addIssue({ code: "custom", path: ["groups"], message: IepErrorMessage.NARRATIVE_STUDENT_TWICE });
      if (value.groups.filter((group) => group.is_rest).length > 1) context.addIssue({ code: "custom", path: ["groups"], message: IepErrorMessage.NARRATIVE_ONE_REST });
    });

  // The coordinator approves the weeks of some students, or sends them back with the reason.
  static readonly REVIEW_DECISION = z
    .object({
      week_starting: week(),
      student_ids: z.array(z.uuid()).min(1).max(LIMITS.IEP_PAGE_SIZE_MAX * 10),
      decision: z.enum(["APPROVE", "REVISE"]),
      note: z.string().trim().max(LIMITS.IEP_REASON_MAX).optional(),
    })
    .strict()
    .superRefine((value, context) => {
      if (value.decision === "REVISE" && !value.note) context.addIssue({ code: "custom", path: ["note"], message: IepErrorMessage.NOTE_TEXT_REQUIRED });
    });

  static readonly SCORES_QUERY = z.object({ week_starting: week() }).strict();

  static readonly SCORES = z
    .object({
      week_starting: week(),
      scores: z
        .array(
          z
            .object({ goal_id: id(), score: scoreOf, achieved: z.boolean().optional() })
            .strict()
            .refine((item) => !item.achieved || item.score >= LIMITS.IEP_ACHIEVED_SCORE_MIN, { error: IepErrorMessage.ACHIEVEMENT_SCORE, path: ["achieved"] }),
        )
        .min(1)
        .max(LIMITS.IEP_PAGE_SIZE_MAX * 10)
        .refine((items) => new Set(items.map((item) => item.goal_id)).size === items.length, { error: IepErrorMessage.DUPLICATE_GOAL_ENTRY }),
    })
    .strict();

  static readonly WEEK_QUERY = z.object({ week_starting: week() }).strict();

  static readonly DISCARD_QUERY = z.object({ week_starting: week(), expected_version: wholeNumber(IepErrorMessage.INVALID_VERSION, 1, 1_000_000) }).strict();

  static readonly VERSION_PARAMS = z.object({ id: id(), number: wholeNumber(IepErrorMessage.INVALID_VERSION, 1, 1_000_000) }).strict();

  static readonly RESTORE = z.object({ week_starting: week(), expected_version: z.number().int().positive() }).strict();

  static readonly SAVE = z.object({ week_starting: week(), expected_version: z.number().int().min(0), entries, ...weekNotes }).strict();

  static readonly SUBMIT = z
    .object({ week_starting: week(), expected_version: z.number().int().positive(), entries: entries.min(1, IepErrorMessage.EVIDENCE_NEEDS_ENTRY), ...weekNotes })
    .strict()
    .refine((value) => value.strengths !== "" && value.challenges !== "" && value.home_school_points.length > 0, { error: IepErrorMessage.EVIDENCE_NEEDS_WEEK_NOTES, path: ["strengths"] });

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
export type IepEvidenceSaveRequest = z.infer<typeof IepEvidenceValidation.SAVE>;
export type IepWeekReviewDecisionRequest = z.infer<typeof IepEvidenceValidation.REVIEW_DECISION>;
export type IepEvidenceSubmitRequest = z.infer<typeof IepEvidenceValidation.SUBMIT>;
export type IepEvidenceDiscardQuery = z.infer<typeof IepEvidenceValidation.DISCARD_QUERY>;
export type IepEvidenceRestoreRequest = z.infer<typeof IepEvidenceValidation.RESTORE>;
export type IepEvidenceReopenRequest = z.infer<typeof IepEvidenceValidation.REOPEN>;

export type IepScoresRequest = z.infer<typeof IepEvidenceValidation.SCORES>;

export type IepWeekNarrativeRequest = z.infer<typeof IepEvidenceValidation.NARRATIVE>;
export type IepWeekNarrativeGroup = IepWeekNarrativeRequest["groups"][number];
