// Paths under <CENTRAL_API_BASE_URL>/api/internal.
export enum CentralPath {
  ACADEMIC_YEARS = "/academic-years",
  CLASSES = "/classes",
  CLASS_TEACHER_ASSIGNMENTS = "/class-teacher-assignments",
  GRADE_SUBJECTS = "/grade-subjects",
  IEP_CATALOG = "/iep-catalog",
  PC_ACTIVITY_ROOMS = "/pc-activity-rooms",
  PC_ASSIGNMENTS = "/pc-assignments",
  STUDENTS = "/students",
  SPECIAL_EDUCATION_STUDENTS = "/students/special-education",
  STUDENT_GUARDIANS = "/students/guardians",
  STUDENT_RELIGIONS = "/students/religions",
  STUDENT_SUPPORT_ASSIGNMENTS = "/student-support-assignments",
}

// The health of one student, by the id of the student in Central.
export type StudentHealthPath = `/students/${string}/health`;
export const studentHealthPath = (centralId: string): StudentHealthPath => `/students/${encodeURIComponent(centralId)}/health`;

export const CENTRAL_TIMEOUT_MS = 10_000;
