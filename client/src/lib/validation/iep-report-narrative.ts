import { z } from "zod";
import { ReviewBlock } from "#lib/constants/class-narrative.ts";
import { IepNarrativePart, IepNarrativeStatus } from "#lib/constants/iep-report-narrative.ts";
import { LIMITS } from "#lib/constants/limits.ts";

const phase = z.object({ position: z.number().int().min(0), name: z.string().max(LIMITS.MEMBER_NAME_MAX).nullable().default(null), reviewers: z.array(z.object({ id: z.uuid(), name: z.string().max(200), approved: z.boolean() })).max(LIMITS.REVIEWERS_PER_PHASE_MAX) });

// The phases of a review, the one that holds the document (null while it is not in review), and why nobody can decide.
export const reviewStandSchema = z.object({ phases: z.array(phase).max(LIMITS.REVIEW_PHASES_MAX), phase: z.number().int().min(0).nullable(), blocked: z.enum(ReviewBlock).nullable().default(null) });

const section = z.object({ part: z.enum(IepNarrativePart), value: z.unknown(), version: z.number().int().min(0), done: z.boolean(), can_write: z.boolean() });

export const iepNarrativeSchema = z.object({
  report_id: z.uuid(),
  report_type: z.string(),
  report_status: z.string(),
  kind: z.string(),
  status: z.enum(IepNarrativeStatus),
  version: z.number().int().min(0),
  sections: z.array(section).max(8),
  can_decide: z.boolean(),
  review: reviewStandSchema,
});

export const iepNarrativeResponseSchema = z.object({ data: iepNarrativeSchema });

export const iepNarrativeReviewsResponseSchema = z.object({
  data: z.array(z.object({ decision: z.string(), comment: z.string(), phase: z.number().int().nullable(), actor_name: z.string(), created_at: z.string() })).max(LIMITS.REPORT_REVIEWS_MAX),
});

export type IepNarrative = z.infer<typeof iepNarrativeSchema>;
export type IepNarrativeSection = IepNarrative["sections"][number];
export type IepNarrativeReview = z.infer<typeof iepNarrativeReviewsResponseSchema>["data"][number];
