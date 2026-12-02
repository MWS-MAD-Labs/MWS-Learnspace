import { midSheetSchema } from "./mid-report.ts";
import { reportSheetResponseSchema } from "./class-report.ts";
import { z } from "zod";
import { GUARDIAN_EMAIL_PATTERN } from "#lib/constants/guardian.ts";
import { IepReportType } from "#lib/constants/iep.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { GuardianText } from "#lib/constants/copy.ts";
import { guardianCopySchema } from "./iep-report.ts";

// Shapes from docs/server/api-guardian-auth.md and api-guardian.md.
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const studentName = z.string().min(1).max(LIMITS.STUDENT_NAME_MAX);

export const guardianMeSchema = z.object({
  email: z.string().max(LIMITS.EMAIL_MAX),
  children: z.array(z.object({ guardian_id: z.uuid(), student_id: z.uuid(), student_name: studentName, relationship: z.string().max(LIMITS.GUARDIAN_RELATIONSHIP_MAX) })),
});
export const guardianMeResponseSchema = z.object({ data: guardianMeSchema });

export const guardianPortalStatusResponseSchema = z.object({ data: z.object({ open: z.boolean(), message: z.string().max(LIMITS.GUARDIAN_PORTAL_MESSAGE_MAX).nullable() }) });

const item = {
  id: z.uuid(),
  student: z.object({ id: z.uuid(), full_name: studentName }),
  report_type: z.enum(IepReportType),
  period_start: date,
  period_end: date,
  published_at: z.string(),
  acknowledged_at: z.string().nullable(),
};
export const guardianReportItemSchema = z.object(item);
export const guardianReportListResponseSchema = z.object({ data: z.object({ items: z.array(guardianReportItemSchema) }) });

export const guardianReportSchema = z.object({
  ...item,
  is_current: z.boolean(),
  // The copy for the family: the report as the sheet the staff print holds it.
  report: guardianCopySchema,
});
export const guardianReportResponseSchema = z.object({ data: guardianReportSchema });

// The monthly report of the class of a child: the item in the list, and the copy of the sheet the guardian reads.
const monthlyItem = {
  id: z.uuid(),
  student: z.object({ id: z.uuid(), full_name: studentName }),
  month: z.string(),
  class_name: z.string().max(LIMITS.CLASS_NAME_MAX),
  published_at: z.string(),
  acknowledged_at: z.string().nullable(),
};
export const guardianMonthlyItemSchema = z.object(monthlyItem);
export const guardianMonthlyListResponseSchema = z.object({ data: z.object({ items: z.array(guardianMonthlyItemSchema) }) });
export const guardianMonthlyReportSchema = z.object({ ...monthlyItem, is_current: z.boolean(), report: reportSheetResponseSchema.shape.data });
export const guardianMonthlyReportResponseSchema = z.object({ data: guardianMonthlyReportSchema });

// The Mid Semester report of the class of a child: the item in the list, and the copy the guardian reads: the sheet, which is also what the PDF of the school is drawn from.
const midItem = { ...monthlyItem, semester_name: z.string().nullable() };
export const guardianMidItemSchema = z.object(midItem);
export const guardianMidListResponseSchema = z.object({ data: z.object({ items: z.array(guardianMidItemSchema) }) });
export const guardianMidReportSchema = z.object({ ...midItem, is_current: z.boolean(), report: midSheetSchema });
export const guardianMidReportResponseSchema = z.object({ data: guardianMidReportSchema });

export type GuardianMidItem = z.infer<typeof guardianMidItemSchema>;
export type GuardianMidReport = z.infer<typeof guardianMidReportSchema>;
export type GuardianMonthlyItem = z.infer<typeof guardianMonthlyItemSchema>;
export type GuardianMonthlyReport = z.infer<typeof guardianMonthlyReportSchema>;

export type GuardianMe = z.infer<typeof guardianMeSchema>;
export type GuardianReportItem = z.infer<typeof guardianReportItemSchema>;
export type GuardianReport = z.infer<typeof guardianReportSchema>;

// The form checks what the server checks, with the same limits.
export const guardianEmailError = (value: string): string | null => {
  const email = value.trim();
  return email.length > 0 && email.length <= LIMITS.EMAIL_MAX && GUARDIAN_EMAIL_PATTERN.test(email) ? null : GuardianText.EMAIL_INVALID;
};

export const guardianCodeError = (value: string): string | null =>
  new RegExp(`^\\d{${LIMITS.GUARDIAN_CODE_LENGTH}}$`).test(value.trim()) ? null : GuardianText.CODE_INVALID;
