import type { z } from "zod";
import { LoadStatus } from "#lib/constants/academic.ts";
import { ApiPath, classesPath, classStudentsPath, type ApiUrl } from "#lib/constants/api.ts";
import { HttpStatus } from "#lib/constants/ui.ts";
import { redirectToSso } from "#lib/utils/sso.ts";
import {
  academicYearsResponseSchema,
  classesResponseSchema,
  studentsResponseSchema,
  supportedStudentsResponseSchema,
  teachingAssignmentsResponseSchema,
  type AcademicYear,
  type SchoolClass,
  type Student,
  type SupportedStudent,
  type TeachingAssignment,
} from "#lib/validation/academic.ts";
import { getJsonWithRefresh } from "./http.ts";

export type ApiResult<T> =
  | { status: LoadStatus.OK; data: T }
  | { status: Exclude<LoadStatus, LoadStatus.OK | LoadStatus.LOADING> };

async function load<T>(path: ApiUrl, schema: z.ZodType<{ data: T }>): Promise<ApiResult<T>> {
  const response = await getJsonWithRefresh(path);
  switch (response.status) {
    case HttpStatus.OK: {
      const parsed = schema.safeParse(response.body);
      return parsed.success ? { status: LoadStatus.OK, data: parsed.data.data } : { status: LoadStatus.UNAVAILABLE };
    }
    case HttpStatus.UNAUTHORIZED:
      redirectToSso();
      return { status: LoadStatus.REDIRECTING };
    case HttpStatus.FORBIDDEN:
      return { status: LoadStatus.FORBIDDEN };
    case HttpStatus.NOT_FOUND:
      return { status: LoadStatus.NOT_FOUND };
    default:
      return { status: LoadStatus.UNAVAILABLE };
  }
}

export const fetchMyAssignments = (): Promise<ApiResult<TeachingAssignment[]>> =>
  load(ApiPath.MY_TEACHING_ASSIGNMENTS, teachingAssignmentsResponseSchema);

export const fetchClasses = (academicYearId?: string): Promise<ApiResult<SchoolClass[]>> =>
  load(classesPath(academicYearId), classesResponseSchema);

export const fetchClassStudents = (classId: string): Promise<ApiResult<Student[]>> =>
  load(classStudentsPath(classId), studentsResponseSchema);

export const fetchMySupportStudents = (): Promise<ApiResult<SupportedStudent[]>> =>
  load(ApiPath.MY_SUPPORT_STUDENTS, supportedStudentsResponseSchema);

export const fetchAcademicYears = (): Promise<ApiResult<AcademicYear[]>> =>
  load(ApiPath.ACADEMIC_YEARS, academicYearsResponseSchema);
