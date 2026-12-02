import { z } from "zod";
import { ClassReportStatus, ReportScale } from "#lib/constants/class-report.ts";
import { LIMITS } from "#lib/constants/limits.ts";

const person = z.object({ id: z.uuid(), full_name: z.string().max(LIMITS.STUDENT_NAME_MAX), nick_name: z.string().max(LIMITS.STUDENT_NAME_MAX) });
const classRef = z.object({ id: z.uuid(), name: z.string().max(LIMITS.CLASS_NAME_MAX) });
const objective = z.object({ id: z.uuid(), text: z.string().max(LIMITS.REPORT_OBJECTIVE_MAX) });
const text = z.string().max(LIMITS.REPORT_TEXT_MAX);

export const pcReportKinds = ["MONTHLY", "MID_SEMESTER", "SEMESTER"] as const;

export const pcStudentsResponseSchema = z.object({
  data: z.object({
    rooms: z
      .array(
        z.object({
          id: z.uuid(),
          name: z.string().max(LIMITS.PC_ROOM_NAME_MAX),
          day: z.string().max(LIMITS.PC_DAY_MAX),
          students: z
            .array(
              person.extend({
                class: classRef,
                reports: z
                  .array(z.object({ kind: z.enum(pcReportKinds), key: z.string().min(1).max(LIMITS.CENTRAL_ID_MAX), label: z.string().max(LIMITS.PC_REPORT_LABEL_MAX).nullable(), status: z.enum(ClassReportStatus) }))
                  .max(LIMITS.PC_REPORTS_MAX),
              }),
            )
            .max(LIMITS.ROSTER_LIST_MAX),
        }),
      )
      .max(LIMITS.PC_ROOMS_MAX),
  }),
});

const header = { student: person, class: classRef, status: z.enum(ClassReportStatus), can_write: z.boolean() };

export const pcMonthlyResponseSchema = z.object({
  data: z.object({
    ...header,
    month: z.string(),
    subjects: z
      .array(
        z.object({
          subject: z.object({ id: z.uuid(), name: z.string().max(LIMITS.SUBJECT_NAME_MAX) }),
          scale: z.enum(ReportScale),
          objectives: z.array(objective).max(LIMITS.REPORT_OBJECTIVES_MAX),
          highlight: text,
          levels: z.record(z.string(), z.number().int().min(1).max(3)),
          version: z.number().int().min(0),
        }),
      )
      .max(LIMITS.REPORT_SUBJECTS_MAX),
  }),
});

export const pcPeriodResponseSchema = z.object({
  data: z.object({
    ...header,
    semester: z.object({ id: z.uuid(), name: z.string().max(LIMITS.PC_REPORT_LABEL_MAX) }),
    activities: z
      .array(
        z.object({
          subject: z.object({ id: z.uuid(), name: z.string().max(LIMITS.SUBJECT_NAME_MAX) }),
          learning_focus: text,
          accomplishments: text,
          areas_of_growth: text,
          classroom_support: text,
          parental_support: text,
          closing: text,
          version: z.number().int().min(0),
          photos: z.array(z.object({ id: z.uuid(), name: z.string().max(255) })).max(LIMITS.MID_GALLERY_PHOTOS_MAX).default([]),
        }),
      )
      .max(LIMITS.REPORT_SUBJECTS_MAX),
  }),
});

export type PcStudents = z.infer<typeof pcStudentsResponseSchema>["data"];
export type PcStudentItem = PcStudents["rooms"][number]["students"][number];
export type PcReportItem = PcStudentItem["reports"][number];
export type PcMonthly = z.infer<typeof pcMonthlyResponseSchema>["data"];
export type PcPeriod = z.infer<typeof pcPeriodResponseSchema>["data"];
