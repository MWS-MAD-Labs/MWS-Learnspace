import { ClassReportErrorMessage, REPORT_MONTH_PATTERN } from "../constants/class-report";
import { IEP_TRACKER_KINDS, IepNarrativeErrorMessage, ReviewKind } from "../constants/iep-narrative";
import { z } from "zod";
import { IepBoardErrorMessage, IepDeliveryAction, IepErrorMessage, IepReportQueue } from "../constants/iep";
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

export class IepReportValidation {
  static readonly LIST_QUERY = z
    .object({
      report_type: type().optional(),
      status: z.enum(IepReportStatus, { error: IepErrorMessage.INVALID_REPORT_STATUS }).optional(),
      ...paging,
    })
    .strict();

  static readonly PERIODS_QUERY = z.object({ report_type: type() }).strict();

  static readonly PUBLISH = z.object(reviewed).strict();

  static readonly DELIVERY = z.object({ action: z.literal(IepDeliveryAction.SEND_NOW), expected_version: z.number().int().positive() }).strict();

  static readonly QUEUE_QUERY = z
    .object({
      queue: z.enum(IepReportQueue, { error: IepErrorMessage.INVALID_REPORT_QUEUE }).default(IepReportQueue.AWAITING),
      report_type: type().optional(),
      // The reports of one period of every student: the days it starts on, whatever their status.
      period_start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, IepBoardErrorMessage.INVALID_PERIOD_START).optional(),
      ...paging,
    })
    .strict();

  // A month of the tracker, one kind of document of it, and for the weekly reports one week (the day it starts on).
  static readonly TRACKER_QUERY = z
    .object({
      month: z.string().regex(REPORT_MONTH_PATTERN, ClassReportErrorMessage.INVALID_MONTH),
      kind: z.enum(IEP_TRACKER_KINDS, { error: IepNarrativeErrorMessage.INVALID_TRACKER_KIND }).default(ReviewKind.IEP_MONTHLY),
      week: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, IepBoardErrorMessage.INVALID_PERIOD_START).optional(),
    })
    .strict();
}

export type IepReportTrackerQuery = z.infer<typeof IepReportValidation.TRACKER_QUERY>;

export type IepReportListQuery = z.infer<typeof IepReportValidation.LIST_QUERY>;
export type IepReportPublishRequest = z.infer<typeof IepReportValidation.PUBLISH>;
export type IepReportDeliveryRequest = z.infer<typeof IepReportValidation.DELIVERY>;
export type IepReportQueueQuery = z.infer<typeof IepReportValidation.QUEUE_QUERY>;
