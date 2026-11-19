import { z } from "zod";
import { Gender, TeacherRole } from "#lib/constants/academic.ts";
import { LIMITS } from "#lib/constants/limits.ts";

// Shapes from docs/server/api-classes.md and api-students.md.
const ref = (max: number) => z.object({ id: z.uuid(), name: z.string().min(1).max(max) });

const unitSchema = ref(LIMITS.UNIT_NAME_MAX);
const gradeSchema = ref(LIMITS.GRADE_NAME_MAX);

export const classSchema = z.object({
  id: z.uuid(),
  name: z.string().min(1).max(LIMITS.CLASS_NAME_MAX),
  academic_year_id: z.uuid(),
  unit: unitSchema.nullable(),
  grade: gradeSchema,
  additional_grades: z.array(gradeSchema),
  student_count: z.number().int().min(0),
  homeroom: z.array(z.object({ person_id: z.string().min(1).max(LIMITS.CENTRAL_ID_MAX), name: z.string().max(LIMITS.MEMBER_NAME_MAX) })).max(LIMITS.ROSTER_LIST_MAX),
});

export const teachingAssignmentSchema = z.object({
  role: z.enum(TeacherRole),
  subject: ref(LIMITS.SUBJECT_NAME_MAX).nullable(),
  class: z.object({
    id: z.uuid(),
    name: z.string().min(1).max(LIMITS.CLASS_NAME_MAX),
    unit: unitSchema.nullable(),
    grade: gradeSchema,
  }),
});

const studentBaseSchema = z.object({
  id: z.uuid(),
  nis: z.string().min(1).max(LIMITS.NIS_MAX).nullable(),
  full_name: z.string().min(1).max(LIMITS.STUDENT_NAME_MAX),
  nick_name: z.string().min(1).max(LIMITS.STUDENT_NICK_NAME_MAX),
  email: z.email().max(LIMITS.EMAIL_MAX),
  gender: z.enum(Gender),
  grade: gradeSchema.nullable(),
});

export const studentSchema = studentBaseSchema.extend({
  support_teachers: z.array(z.object({ name: z.string().min(1).max(LIMITS.MEMBER_NAME_MAX) })),
});

export const supportedStudentSchema = studentBaseSchema.extend({
  class: z.object({ id: z.uuid(), name: z.string().min(1).max(LIMITS.CLASS_NAME_MAX) }).nullable(),
});

export const classesResponseSchema = z.object({ data: z.array(classSchema) });
export const teachingAssignmentsResponseSchema = z.object({ data: z.array(teachingAssignmentSchema) });
export const studentsResponseSchema = z.object({ data: z.array(studentSchema) });
export const supportedStudentsResponseSchema = z.object({ data: z.array(supportedStudentSchema) });

export type SchoolClass = z.infer<typeof classSchema>;
export type TeachingAssignment = z.infer<typeof teachingAssignmentSchema>;
export type Student = z.infer<typeof studentSchema>;
export type SupportedStudent = z.infer<typeof supportedStudentSchema>;

export const semesterSchema = z.object({
  id: z.uuid(),
  name: z.string().min(1).max(LIMITS.SEMESTER_NAME_MAX),
  position: z.number().int().min(1).max(LIMITS.SEMESTER_POSITION_MAX),
  start_date: z.string(),
  end_date: z.string(),
  half_end_date: z.string().nullable(),
});

export const academicYearSchema = z.object({
  id: z.uuid(),
  name: z.string().min(1).max(LIMITS.ACADEMIC_YEAR_NAME_MAX),
  start_date: z.string(),
  end_date: z.string().nullable(),
  is_active: z.boolean(),
  semesters: z.array(semesterSchema).max(LIMITS.SEMESTER_POSITION_MAX),
});

export const academicYearsResponseSchema = z.object({ data: z.array(academicYearSchema) });

export type AcademicYear = z.infer<typeof academicYearSchema>;
export type Semester = z.infer<typeof semesterSchema>;
