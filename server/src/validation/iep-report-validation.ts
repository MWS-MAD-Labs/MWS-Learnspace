import { z } from "zod";
import { IepDeliveryAction, IepErrorMessage, IepReportQueue, IepReviewCommand, IepReviewStage } from "../constants/iep";
import { LIMITS } from "../constants/limits";
import { IepReportStatus, IepReportType } from "../generated/prisma/client";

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

const decision = z.discriminatedUnion("command", [
  z.object({ command: z.literal(IepReviewCommand.APPROVE), ...reviewed }).strict(),
  z
    .object({ command: z.literal(IepReviewCommand.REQUEST_REVISION), ...reviewed, comment: z.string({ error: IepErrorMessage.COMMENT_REQUIRED }).trim().min(1, IepErrorMessage.COMMENT_REQUIRED).max(LIMITS.IEP_REPORT_COMMENT_MAX) })
    .strict(),
]);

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
    })
    .strict();

  static readonly DECISION = decision;

  static readonly DELIVERY = z.discriminatedUnion("action", [
    z.object({ action: z.literal(IepDeliveryAction.SEND_NOW), expected_version: z.number().int().positive() }).strict(),
    z.object({ action: z.literal(IepDeliveryAction.HOLD), expected_version: z.number().int().positive() }).strict(),
    z.object({ action: z.literal(IepDeliveryAction.SCHEDULE), expected_version: z.number().int().positive(), send_on: z.string({ error: IepErrorMessage.DELIVERY_DATE_INVALID }).regex(/^\d{4}-\d{2}-\d{2}$/, IepErrorMessage.DELIVERY_DATE_INVALID) }).strict(),
  ]);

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
