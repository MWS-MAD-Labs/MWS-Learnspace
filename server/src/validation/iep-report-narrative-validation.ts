import { z } from "zod";
import { IepErrorMessage, IepReviewCommand } from "../constants/iep";
import { IEP_NARRATIVE_PARTS, IepNarrativeErrorMessage, IepNarrativePart } from "../constants/iep-narrative";
import { LIMITS } from "../constants/limits";
import type { IepReportType } from "../generated/prisma/client";

const text = (max: number) => z.string().trim().max(max);
const point = (max: number) => z.string().trim().min(1).max(max);

// What each card holds. The four of a week keep the limits of the evidence they are saved in.
const VALUE: Record<IepNarrativePart, z.ZodType> = {
  [IepNarrativePart.STRENGTHS]: text(LIMITS.IEP_EVIDENCE_TEXT_MAX),
  [IepNarrativePart.CHALLENGES]: text(LIMITS.IEP_EVIDENCE_TEXT_MAX),
  [IepNarrativePart.SPECIAL_NOTE]: text(LIMITS.IEP_EVIDENCE_TEXT_MAX),
  [IepNarrativePart.HOME_SCHOOL_POINTS]: z
    .array(point(LIMITS.IEP_HOME_POINT_MAX).refine((value) => !/[\r\n]/.test(value), IepErrorMessage.POINT_ONE_LINE))
    .max(LIMITS.IEP_POINTS_MAX),
  [IepNarrativePart.NARRATIVE]: text(LIMITS.IEP_NARRATIVE_MAX),
  [IepNarrativePart.RECOMMENDATIONS]: z.array(point(LIMITS.IEP_RECOMMENDATION_MAX)).max(LIMITS.IEP_RECOMMENDATIONS_MAX),
  [IepNarrativePart.GOAL_NOTES]: z
    .array(z.object({ goal_id: z.uuid(IepErrorMessage.INVALID_ID), text: point(LIMITS.IEP_GOAL_NOTE_MAX) }).strict())
    .max(LIMITS.IEP_GOAL_NOTES_MAX)
    .refine((notes) => new Set(notes.map((note) => note.goal_id)).size === notes.length, IepErrorMessage.REPORT_GOAL_NOTE_UNKNOWN),
};

export class IepReportNarrativeValidation {
  static readonly PARAMS = z.object({ id: z.uuid(IepErrorMessage.INVALID_ID) }).strict();

  static readonly PART_PARAMS = z.object({ id: z.uuid(IepErrorMessage.INVALID_ID), part: z.enum(IepNarrativePart, { error: IepNarrativeErrorMessage.INVALID_PART }) }).strict();

  static readonly SAVE = z.object({ expected_version: z.number().int().positive(), value: z.unknown() }).strict();

  // The words of a card, checked for the card and the kind of report it is on.
  static value(type: IepReportType, part: IepNarrativePart, value: unknown): { ok: true; data: unknown } | { ok: false; message: string } {
    if (!IEP_NARRATIVE_PARTS[type].includes(part)) return { ok: false, message: IepNarrativeErrorMessage.PART_NOT_FOR_REPORT };
    const parsed = VALUE[part].safeParse(value);
    return parsed.success ? { ok: true, data: parsed.data } : { ok: false, message: parsed.error.issues[0]?.message ?? IepNarrativeErrorMessage.INVALID_VALUE };
  }

  static readonly DONE = z.object({ expected_version: z.number().int().positive() }).strict();

  static readonly DECISION = z
    .object({
      command: z.enum(IepReviewCommand, { error: IepErrorMessage.COMMENT_REQUIRED }),
      comment: z.string().trim().max(LIMITS.IEP_REPORT_COMMENT_MAX).default(""),
      expected_version: z.number().int().positive(),
    })
    .strict()
    .refine((value) => value.command !== IepReviewCommand.REQUEST_REVISION || value.comment.length > 0, { message: IepNarrativeErrorMessage.COMMENT_REQUIRED, path: ["comment"] });
}

export type IepNarrativeSaveRequest = z.infer<typeof IepReportNarrativeValidation.SAVE>;
export type IepNarrativeDecisionRequest = z.infer<typeof IepReportNarrativeValidation.DECISION>;
