import { z } from "zod";
import { LIMITS } from "../constants/limits";
import { ClassReportKind } from "../generated/prisma/client";

export const UserNotificationValidation = {
  CLASS_PARAMS: z.object({ class_id: z.uuid() }).strict(),
  REPORT_READ: z.object({
    class_id: z.uuid(),
    report_kind: z.enum(ClassReportKind),
    period_key: z.string().min(1).max(LIMITS.NOTIFICATION_REPORT_PERIOD_MAX),
  }).strict(),
  EMPTY: z.object({}).strict(),
};

export type MarkNotificationReportReadRequest = z.infer<typeof UserNotificationValidation.REPORT_READ>;
