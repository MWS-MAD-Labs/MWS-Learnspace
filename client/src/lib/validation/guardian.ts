import { z } from "zod";
import { GUARDIAN_EMAIL_PATTERN, GuardianGoalStatus } from "#lib/constants/guardian.ts";
import { IepReportType } from "#lib/constants/iep.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { GuardianText } from "#lib/constants/copy.ts";

// Shapes from docs/server/api-guardian-auth.md and api-guardian.md.
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const studentName = z.string().min(1).max(LIMITS.STUDENT_NAME_MAX);
const text = z.string().max(LIMITS.IEP_TEXT_MAX);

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

export const guardianGoalSchema = z.object({
  goal_id: z.uuid(),
  goal_text: text,
  status: z.enum(GuardianGoalStatus),
  weeks_of_evidence: z.number().int().min(0),
  progress: text,
});

export const guardianReportSchema = z.object({
  ...item,
  is_current: z.boolean(),
  report: z.object({
    student: z.object({ id: z.uuid(), full_name: studentName }),
    goals: z.array(guardianGoalSchema),
    // The notes of the latest week, for the whole report.
    strengths: z.string().max(LIMITS.IEP_EVIDENCE_TEXT_MAX),
    challenges: z.string().max(LIMITS.IEP_EVIDENCE_TEXT_MAX),
    home_school_points: z.array(z.string().max(LIMITS.IEP_HOME_POINT_MAX)).max(LIMITS.IEP_POINTS_MAX),
    weeks_expected: z.number().int().min(0).nullable(), weeks_written: z.number().int().min(0).nullable() }),
});
export const guardianReportResponseSchema = z.object({ data: guardianReportSchema });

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
