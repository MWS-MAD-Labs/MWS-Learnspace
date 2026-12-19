import { z } from "zod";
import { LIMITS } from "../constants/limits";
import { ReportPillar, TeacherRole, WorkforceMemberType } from "../generated/prisma/client";
import { centralId } from "./central-academic-validation";

const label = (max: number) => z.string().trim().min(1).max(max);

// One item of Central's /classes list. Fields Learnspace does not use are dropped.
export const centralClassSchema = z
  .object({
    class_id: centralId(),
    class_name: label(LIMITS.CLASS_NAME_MAX),
    grade_id: centralId(),
    grade_name: label(LIMITS.GRADE_NAME_MAX),
    additional_grade_ids: z.array(centralId()).max(LIMITS.ADDITIONAL_GRADES_MAX),
    additional_grade_names: z.array(label(LIMITS.GRADE_NAME_MAX)).max(LIMITS.ADDITIONAL_GRADES_MAX),
    unit_id: centralId().nullable(),
    unit_name: label(LIMITS.UNIT_NAME_MAX).nullable(),
    academic_year_id: centralId(),
  })
  .refine(
    (item) => item.additional_grade_ids.length === item.additional_grade_names.length,
    "Additional grade ids and names do not match",
  )
  .refine((item) => (item.unit_id === null) === (item.unit_name === null), "Unit id and name must come together");

// One item of Central's /class-teacher-assignments list.
// One subject of one grade, as Central lists the subjects of each grade.
export const centralGradeSubjectSchema = z.object({
  grade_id: z.string().trim().min(1).max(64),
  subject_id: z.string().trim().min(1).max(64),
  subject_name: label(LIMITS.SUBJECT_NAME_MAX),
  subject_pillar: z.enum(ReportPillar).nullable().optional(),
  subject_homeroom_held: z.boolean().optional(),
  subject_is_religion: z.boolean().optional(),
  subject_religion_coverage_mode: z.enum(["ALL", "SELECTED"]).optional(),
  subject_religion_codes: z.array(z.string().trim().min(1).max(40)).max(50).optional(),
});

export const centralAssignmentSchema = z.object({
  class_id: centralId(),
  role: z.enum(TeacherRole),
  subject: label(LIMITS.SUBJECT_NAME_MAX).nullable(),
  // The subject in Central, which keeps its id when it is renamed. Left out by an older Central, then the subject is known by its name.
  subject_id: z.string().trim().min(1).max(64).nullish().transform((value) => (value ? value : null)),
  subject_name: label(LIMITS.SUBJECT_NAME_MAX).nullish().transform((value) => (value ? value : null)),
  // The pillar Central places the subject under; left out by an older Central, then none.
  subject_pillar: z.enum(ReportPillar).nullable().optional(),
  // Held by the homeroom teachers of the class; left out by an older Central, then not.
  subject_homeroom_held: z.boolean().optional(),
  subject_is_religion: z.boolean().optional(),
  subject_religion_coverage_mode: z.enum(["ALL", "SELECTED"]).optional(),
  subject_religion_codes: z.array(z.string().trim().min(1).max(40)).max(50).optional(),
  workforce_member: z.object({
    type: z.enum(WorkforceMemberType),
    id: centralId(),
    person_id: centralId(),
    email: z
      .email()
      .max(LIMITS.EMAIL_MAX)
      .transform((email) => email.toLowerCase()),
    full_name: label(LIMITS.MEMBER_NAME_MAX),
    // The job position in Central. Left out by an older Central, then the assignment has none.
    job_position: z.string().trim().max(LIMITS.JOB_POSITION_MAX).nullish().transform((value) => (value ? value : null)),
  }),
});

export type CentralClass = z.infer<typeof centralClassSchema>;
export type CentralAssignment = z.infer<typeof centralAssignmentSchema>;
