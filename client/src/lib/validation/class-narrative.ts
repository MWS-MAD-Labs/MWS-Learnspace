import { z } from "zod";
import { NarrativePart, NarrativeStatus } from "#lib/constants/class-narrative.ts";

const group = z.object({
  level: z.number().int().min(1).max(3),
  is_rest: z.boolean(),
  student_ids: z.array(z.string()),
  texts: z.partialRecord(z.enum(NarrativePart), z.string()),
});

const subject = z.object({
  subject_id: z.string(),
  subject_name: z.string(),
  homeroom_held: z.boolean(),
  focus: z.string(),
  version: z.number().int().min(0),
  can_write: z.boolean(),
  groups: z.array(group),
});

export const classNarrativeResponseSchema = z.object({
  data: z.object({ status: z.enum(NarrativeStatus).nullable(), version: z.number().int().min(0), subjects: z.array(subject), can_submit: z.boolean(), can_decide: z.boolean() }),
});
export type ClassNarrative = z.infer<typeof classNarrativeResponseSchema>["data"];
export type NarrativeSubject = ClassNarrative["subjects"][number];
export type NarrativeGroup = NarrativeSubject["groups"][number];

export const narrativeReviewsResponseSchema = z.object({ data: z.array(z.object({ decision: z.string(), comment: z.string(), actor_name: z.string(), created_at: z.string() })) });
export type NarrativeReview = z.infer<typeof narrativeReviewsResponseSchema>["data"][number];

export const narrativeApplyResponseSchema = z.object({ data: z.object({ written: z.number().int().min(0), kept: z.number().int().min(0), too_long: z.number().int().min(0) }).nullable() });
