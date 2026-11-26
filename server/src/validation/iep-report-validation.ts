import { z } from "zod";
import { IepDeliveryAction, IepErrorMessage, IepReportQueue, IepReviewCommand, IepReviewStage, IepRevisionMessage } from "../constants/iep";
import { LIMITS } from "../constants/limits";
import { IepReportStatus, IepReportType, IepRevisionTarget } from "../generated/prisma/client";

const id = () => z.uuid(IepErrorMessage.INVALID_ID);
const type = () => z.enum(IepReportType, { error: IepErrorMessage.INVALID_REPORT_TYPE });
const wholeNumber = (message: string, min: number, max: number) =>
  z
    .string()
    .regex(/^\d{1,9}$/, message)
    .transform(Number)
    .refine((value) => value >= min && value <= max, message);
const paging = {
  page: wholeNumber(IepErrorMessage.INVALID_PAGE, 1, 1_000_000).default(1),
  size: wholeNumber(IepErrorMessage.INVALID_REPORT_SIZE, 1, LIMITS.IEP_REPORT_SIZE_MAX).default(LIMITS.IEP_REPORT_SIZE_DEFAULT),
};

const reviewed = { expected_version: z.number().int().positive(), expected_report_version_id: id() };

// One field of the week the coordinator asks to be put right. Which one is said by `ref`: the goal for a score, a strategy or a response, the number of the
// point for a home-school point, the file for a photo; the strengths, the challenges and the special note are the whole field and say none.
const GOAL_LIKE = new Set<IepRevisionTarget>([IepRevisionTarget.SCORE, IepRevisionTarget.STRATEGY, IepRevisionTarget.RESPONSE, IepRevisionTarget.PHOTO]);
const revisionItem = z
  .object({
    target: z.enum(IepRevisionTarget, { error: IepRevisionMessage.TARGET_UNKNOWN }),
    ref: z.string().trim().max(64).optional(),
    comment: z.string({ error: IepErrorMessage.COMMENT_REQUIRED }).trim().min(1, IepErrorMessage.COMMENT_REQUIRED).max(LIMITS.IEP_REVISION_ITEM_MAX),
  })
  .strict()
  .superRefine((item, context) => {
    const needsRef = item.target === IepRevisionTarget.HOME_POINT || GOAL_LIKE.has(item.target);
    if (needsRef && !item.ref) context.addIssue({ code: "custom", path: ["ref"], message: IepRevisionMessage.REF_REQUIRED });
    else if (!needsRef && item.ref) context.addIssue({ code: "custom", path: ["ref"], message: IepRevisionMessage.REF_NOT_ALLOWED });
    else if (item.ref && item.target === IepRevisionTarget.HOME_POINT && !/^\d{1,2}$/.test(item.ref)) context.addIssue({ code: "custom", path: ["ref"], message: IepRevisionMessage.INVALID_REF });
    else if (item.ref && GOAL_LIKE.has(item.target) && !z.uuid().safeParse(item.ref).success) context.addIssue({ code: "custom", path: ["ref"], message: IepRevisionMessage.INVALID_REF });
  });

// A revision says what to put right in words, or point by point, or both.
const revision = z
  .object({
    command: z.literal(IepReviewCommand.REQUEST_REVISION),
    ...reviewed,
    comment: z.string({ error: IepErrorMessage.COMMENT_REQUIRED }).trim().max(LIMITS.IEP_REPORT_COMMENT_MAX).optional(),
    items: z.array(revisionItem).max(LIMITS.IEP_REVISION_ITEMS_MAX).optional(),
  })
  .strict()
  .refine((value) => (value.comment ?? "") !== "" || (value.items?.length ?? 0) > 0, { path: ["comment"], message: IepErrorMessage.COMMENT_REQUIRED });

const decision = z.discriminatedUnion("command", [z.object({ command: z.literal(IepReviewCommand.APPROVE), ...reviewed }).strict(), revision]);

export class IepRevisionValidation {
  static readonly RESOLVE = z.object({ resolved: z.boolean({ error: IepRevisionMessage.INVALID_RESOLVED }) }).strict();
}

export class IepReportValidation {
  static readonly LIST_QUERY = z
    .object({
      report_type: type().optional(),
      status: z.enum(IepReportStatus, { error: IepErrorMessage.INVALID_REPORT_STATUS }).optional(),
      ...paging,
    })
    .strict();

  static readonly SUBMIT = z.object(reviewed).strict();

  static readonly PUBLISH = z.object(reviewed).strict();

  static readonly NARRATIVE = z
    .object({
      expected_version: z.number().int().positive(),
      narrative: z.string({ error: IepErrorMessage.REPORT_NARRATIVE_REQUIRED }).trim().max(LIMITS.IEP_NARRATIVE_MAX),
      // What the parents are asked to do, one point each; may stay empty.
      recommendations: z.array(z.string().trim().min(1).max(LIMITS.IEP_RECOMMENDATION_MAX)).max(LIMITS.IEP_RECOMMENDATIONS_MAX).default([]),
      // What is said of each goal (mid semester only), one note for a goal.
      goal_notes: z
        .array(z.object({ goal_id: z.uuid(IepErrorMessage.INVALID_ID), text: z.string().trim().min(1).max(LIMITS.IEP_GOAL_NOTE_MAX) }).strict())
        .max(LIMITS.IEP_GOAL_NOTES_MAX)
        .refine((notes) => new Set(notes.map((note) => note.goal_id)).size === notes.length, IepErrorMessage.REPORT_GOAL_NOTE_UNKNOWN)
        .default([]),
    })
    .strict();

  static readonly DECISION = decision;

  static readonly DELIVERY = z.object({ action: z.literal(IepDeliveryAction.SEND_NOW), expected_version: z.number().int().positive() }).strict();

  static readonly QUEUE_QUERY = z
    .object({
      stage: z.enum(IepReviewStage, { error: IepErrorMessage.INVALID_REPORT_STAGE }),
      queue: z.enum(IepReportQueue, { error: IepErrorMessage.INVALID_REPORT_QUEUE }).default(IepReportQueue.AWAITING),
      report_type: type().optional(),
      ...paging,
    })
    .strict();
}

export type IepReportListQuery = z.infer<typeof IepReportValidation.LIST_QUERY>;
export type IepReportPublishRequest = z.infer<typeof IepReportValidation.PUBLISH>;
export type IepReportNarrativeRequest = z.infer<typeof IepReportValidation.NARRATIVE>;
export type IepReportSubmitRequest = z.infer<typeof IepReportValidation.SUBMIT>;
export type IepReportDeliveryRequest = z.infer<typeof IepReportValidation.DELIVERY>;
export type IepReportDecisionRequest = z.infer<typeof IepReportValidation.DECISION>;
export type IepReportQueueQuery = z.infer<typeof IepReportValidation.QUEUE_QUERY>;
