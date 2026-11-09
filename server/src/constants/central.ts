// Paths under <CENTRAL_API_BASE_URL>/api/internal.
export enum CentralPath {
  ACADEMIC_YEARS = "/academic-years",
  CLASSES = "/classes",
  CLASS_TEACHER_ASSIGNMENTS = "/class-teacher-assignments",
  STUDENTS = "/students",
  SPECIAL_EDUCATION_STUDENTS = "/students/special-education",
  STUDENT_GUARDIANS = "/students/guardians",
  STUDENT_SUPPORT_ASSIGNMENTS = "/student-support-assignments",
}

export const CENTRAL_TIMEOUT_MS = 10_000;
