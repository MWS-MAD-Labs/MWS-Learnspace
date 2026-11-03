export enum ApiPath {
  AUTH_ME = "/api/auth/me",
  AUTH_SSO = "/api/auth/sso",
  CLASSES = "/api/classes",
  MY_TEACHING_ASSIGNMENTS = "/api/teaching-assignments/me",
  MY_SUPPORT_STUDENTS = "/api/support-students/me",
  ACADEMIC_YEARS = "/api/academic-years",
  ATTENDANCE_OVERVIEW = "/api/attendance/overview",
  ATTENDANCE_AUDIT = "/api/attendance/audit",
  SCHOOL_HOLIDAYS = "/api/school-holidays",
}

export type ClassStudentsPath = `${ApiPath.CLASSES}/${string}/students`;
export type ClassesPath = `${ApiPath.CLASSES}?${string}`;

export enum ClassQuery {
  ACADEMIC_YEAR_ID = "academic_year_id",
}

export const classesPath = (academicYearId?: string): ApiPath.CLASSES | ClassesPath =>
  academicYearId
    ? `${ApiPath.CLASSES}?${new URLSearchParams({ [ClassQuery.ACADEMIC_YEAR_ID]: academicYearId })}`
    : ApiPath.CLASSES;

export const classStudentsPath = (classId: string): ClassStudentsPath =>
  `${ApiPath.CLASSES}/${encodeURIComponent(classId)}/students`;

export type ClassAttendancePath = `${ApiPath.CLASSES}/${string}/attendance${string}`;

export const classAttendancePath = (classId: string, date?: string): ClassAttendancePath =>
  `${ApiPath.CLASSES}/${encodeURIComponent(classId)}/attendance${date ? `?${new URLSearchParams({ [AttendanceQuery.DATE]: date })}` : ""}`;

export enum AttendanceQuery {
  DATE = "date",
  STUDENT_ID = "student_id",
  FROM = "from",
  TO = "to",
  CLASS_ID = "class_id",
  CHANGED_BY = "changed_by",
  KIND = "kind",
  PAGE = "page",
  SIZE = "size",
}

const attendanceBase = (classId: string): `${ApiPath.CLASSES}/${string}/attendance` =>
  `${ApiPath.CLASSES}/${encodeURIComponent(classId)}/attendance`;

export const classAttendanceHistoryPath = (classId: string, date: string, studentId: string): ClassAttendancePath =>
  `${attendanceBase(classId)}/history?${new URLSearchParams({ [AttendanceQuery.DATE]: date, [AttendanceQuery.STUDENT_ID]: studentId })}`;

export const classAttendanceRecapPath = (classId: string, from: string, to: string): ClassAttendancePath =>
  `${attendanceBase(classId)}/recap?${new URLSearchParams({ [AttendanceQuery.FROM]: from, [AttendanceQuery.TO]: to })}`;

export type AttendanceOverviewPath = `${ApiPath.ATTENDANCE_OVERVIEW}?${string}`;

export const attendanceOverviewPath = (from: string, to: string): AttendanceOverviewPath =>
  `${ApiPath.ATTENDANCE_OVERVIEW}?${new URLSearchParams({ [AttendanceQuery.FROM]: from, [AttendanceQuery.TO]: to })}`;

export type AttendanceAuditPath = `${ApiPath.ATTENDANCE_AUDIT}?${string}`;

// Empty filters are left out, so the server sees only what the user chose.
export const attendanceAuditPath = (params: Partial<Record<AttendanceQuery, string>>): AttendanceAuditPath =>
  `${ApiPath.ATTENDANCE_AUDIT}?${new URLSearchParams(Object.entries(params).filter(([, value]) => value !== undefined && value !== ""))}`;

export type HolidayPath = `${ApiPath.SCHOOL_HOLIDAYS}/${string}`;

export const holidayPath = (id: string): HolidayPath => `${ApiPath.SCHOOL_HOLIDAYS}/${encodeURIComponent(id)}`;

export type ApiUrl = ApiPath | ClassesPath | ClassStudentsPath | ClassAttendancePath | AttendanceOverviewPath | AttendanceAuditPath | HolidayPath;

export enum SsoQuery {
  RETURN_TO = "returnTo",
}

export enum HubPath {
  REFRESH = "/auth/refresh",
}

// The Hub asks for this header so a refresh can never come from a plain form post.
export const HUB_REQUEST_HEADER = { "X-Requested-With": "mws" } as const;
