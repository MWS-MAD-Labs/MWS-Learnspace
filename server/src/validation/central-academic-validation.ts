import { z } from "zod";
import { LIMITS } from "../constants/limits";
import { isoDate } from "./date-validation";

const YEAR_NAME_PATTERN = /^(\d{4})\/(\d{4})$/;

export const centralId = () => z.string().min(1).max(LIMITS.CENTRAL_ID_MAX);

export enum CentralAcademicYearStatus {
  UPCOMING = "UPCOMING",
  ACTIVE = "ACTIVE",
  COMPLETED = "COMPLETED",
}

const isConsecutiveYears = (name: string) => {
  const match = name.match(YEAR_NAME_PATTERN);
  return Boolean(match) && Number(match![2]) === Number(match![1]) + 1;
};

const notBefore = (start: string, end: string | null) => end === null || end >= start;
export const unique = <T>(values: T[]) => new Set(values).size === values.length;

const semesterSchema = z
  .object({
    semester_id: centralId(),
    name: z.string().trim().min(1).max(LIMITS.SEMESTER_NAME_MAX),
    position: z.number().int().min(1).max(LIMITS.SEMESTER_POSITION_MAX),
    start_date: isoDate(),
    end_date: isoDate(),
    // Optional, so the year sync keeps working against a Central that does not send it yet.
    half_end_date: isoDate()
      .nullish()
      .transform((value) => value ?? null),
  })
  .refine((semester) => notBefore(semester.start_date, semester.end_date), "Semester ends before it starts")
  .refine(
    (semester) =>
      semester.half_end_date === null ||
      (semester.half_end_date >= semester.start_date && semester.half_end_date < semester.end_date),
    "Mid semester end must be inside the semester",
  );

const academicYearSchema = z
  .object({
    academic_year_id: centralId(),
    academic_year: z
      .string()
      .max(LIMITS.ACADEMIC_YEAR_NAME_MAX)
      .refine(isConsecutiveYears, "Academic year must be YYYY/YYYY with consecutive years"),
    start_date: isoDate(),
    end_date: isoDate().nullable(),
    // Older Central versions omitted status; date fallback keeps those responses usable.
    status: z.enum(CentralAcademicYearStatus).optional(),
    semesters: z.array(semesterSchema).max(LIMITS.SEMESTER_POSITION_MAX),
  })
  .refine((year) => notBefore(year.start_date, year.end_date), "Academic year ends before it starts")
  .refine((year) => unique(year.semesters.map((semester) => semester.position)), "Duplicate semester position");

// Central's answer. Fields Learnspace does not use are dropped.
export const centralAcademicYearsSchema = z
  .object({ data: z.array(academicYearSchema).max(LIMITS.ACADEMIC_YEARS_PER_SYNC_MAX) })
  .refine((body) => unique(body.data.map((year) => year.academic_year_id)), "Duplicate academic year id")
  .refine(
    (body) => unique(body.data.flatMap((year) => year.semesters.map((semester) => semester.semester_id))),
    "Duplicate semester id",
  );

export type CentralAcademicYear = z.infer<typeof academicYearSchema>;
export type CentralSemester = z.infer<typeof semesterSchema>;
