import { z } from "zod";
import { ReviewKind } from "#lib/constants/class-narrative.ts";
import { ClassReportDeliveryState, WaitingAct } from "#lib/constants/class-report.ts";
import { IepDeliveryState } from "#lib/constants/iep.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { trackerCell } from "./class-report.ts";

// Shapes from docs/server/api-iep.md, "Tracker laporan IEP".
const kind = z.enum([ReviewKind.IEP_WEEKLY, ReviewKind.IEP_MONTHLY, ReviewKind.IEP_MID_SEMESTER, ReviewKind.IEP_SEMESTER, ReviewKind.IEP_PROGRAM]);
const week = z.object({ week_number: z.number().int().min(1), start: z.string(), end: z.string() });
const semester = z.object({ id: z.uuid(), name: z.string().max(LIMITS.SEMESTER_NAME_MAX) }).nullable();
const student = z.object({ id: z.uuid(), full_name: z.string().max(LIMITS.STUDENT_NAME_MAX) });

export const iepReportTrackerResponseSchema = z.object({
  data: z.object({
    month: z.string(),
    kind,
    kinds: z.array(kind),
    weeks: z.array(week),
    week: z.string().nullable(),
    semester,
    last_month: z.string(),
    fill_deadline: z.string().nullable(),
    items: z
      .array(
        z.object({
          student,
          class_name: z.string().max(LIMITS.CLASS_NAME_MAX).nullable(),
          unit_name: z.string().max(LIMITS.UNIT_NAME_MAX).nullable(),
          se_teachers: z.array(z.object({ person_id: z.string().min(1).max(LIMITS.CENTRAL_ID_MAX), name: z.string().max(LIMITS.MEMBER_NAME_MAX) })).max(LIMITS.ROSTER_LIST_MAX),
          document_id: z.uuid().nullable(),
          // An IEP report can also be held back from the guardians.
          report: trackerCell.extend({ delivery_state: z.enum({ ...ClassReportDeliveryState, HELD: IepDeliveryState.HELD }).nullable() }),
        }),
      )
      .max(LIMITS.IEP_TRACKER_STUDENTS_MAX),
  }),
});
export type IepReportTracker = z.infer<typeof iepReportTrackerResponseSchema>["data"];
export type IepReportTrackerItem = IepReportTracker["items"][number];
export type IepTrackerKind = z.infer<typeof kind>;

// The documents of any month that wait for the person (GET /api/iep/report-waiting).
export const waitingIepReportsResponseSchema = z.object({
  data: z
    .array(
      z.object({
        id: z.uuid(),
        student,
        kind,
        month: z.string(),
        period_start: z.string(),
        week: week.nullable(),
        semester,
        act: z.enum(WaitingAct),
        phase_name: z.string().max(LIMITS.MEMBER_NAME_MAX).nullable(),
        points: z.number().int().min(0),
        since: z.string().nullable(),
      }),
    )
    .max(LIMITS.WAITING_REPORTS_MAX),
});
export type WaitingIepReport = z.infer<typeof waitingIepReportsResponseSchema>["data"][number];
