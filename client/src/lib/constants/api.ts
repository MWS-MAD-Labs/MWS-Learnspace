import { PERIOD_KIND_CONFIG, PeriodKind } from "#lib/constants/class-report.ts";
import { NarrativeKind } from "#lib/constants/class-narrative.ts";
export enum ApiPath {
  AUTH_ME = "/api/auth/me",
  AUTH_SSO = "/api/auth/sso",
  CLASSES = "/api/classes",
  CLASS_REPORTS = "/api/class-reports",
  NOTIFICATIONS = "/api/notifications",
  MY_TEACHING_ASSIGNMENTS = "/api/teaching-assignments/me",
  MY_SUPPORT_STUDENTS = "/api/support-students/me",
  ACADEMIC_YEARS = "/api/academic-years",
  ATTENDANCE_OVERVIEW = "/api/attendance/overview",
  ATTENDANCE_AUDIT = "/api/attendance/audit",
  ATTENDANCE_CORRECTIONS = "/api/attendance/corrections",
  SCHOOL_HOLIDAYS = "/api/school-holidays",
  OBSERVATION_DEFINITIONS = "/api/observation-definitions",
  OBSERVATION_ASSIGNMENTS = "/api/observation-assignments",
  OBSERVATION_AUDIT = "/api/observation-audit",
  OBSERVATION_SUMMARY = "/api/observation-summary",
  IEP_STUDENTS = "/api/iep/students",
  AUDIT_SUMMARY = "/api/audit-summary",
  SCHOOL_HOURS = "/api/school-hours",
  GRADES = "/api/grades",
  UNITS = "/api/units",
  GUARDIAN_PORTAL = "/api/guardian-portal",
  GUARDIAN_PORTAL_PERIODS = "/api/guardian-portal/periods",
  DIRECTORY_STUDENTS = "/api/directory/students",
  DIRECTORY_TEACHERS = "/api/directory/teachers",
}

export enum DirectoryQuery {
  SEARCH = "search",
  UNIT = "unit_id",
  PAGE = "page",
  SIZE = "size",
}

export type DirectoryPath = `${ApiPath.DIRECTORY_STUDENTS}?${string}` | `${ApiPath.DIRECTORY_TEACHERS}?${string}`;
const directoryPath = (base: ApiPath.DIRECTORY_STUDENTS | ApiPath.DIRECTORY_TEACHERS, params: Partial<Record<DirectoryQuery, string>>): DirectoryPath =>
  `${base}?${new URLSearchParams(Object.entries(params).filter(([, value]) => value !== undefined && value !== ""))}`;
export const directoryStudentsPath = (params: Partial<Record<DirectoryQuery, string>>) => directoryPath(ApiPath.DIRECTORY_STUDENTS, params);
export const directoryTeachersPath = (params: Partial<Record<DirectoryQuery, string>>) => directoryPath(ApiPath.DIRECTORY_TEACHERS, params);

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
export type AttendanceCorrectionPath = `${ApiPath.ATTENDANCE_CORRECTIONS}${string}` | `${ApiPath.CLASSES}/${string}/attendance/corrections`;

export const classAttendancePath = (classId: string, date?: string): ClassAttendancePath =>
  `${ApiPath.CLASSES}/${encodeURIComponent(classId)}/attendance${date ? `?${new URLSearchParams({ [AttendanceQuery.DATE]: date })}` : ""}`;

export enum AttendanceQuery {
  DATE = "date",
  VIEW = "view",
  STUDENT_ID = "student_id",
  FROM = "from",
  TO = "to",
  CLASS_ID = "class_id",
  UNIT_ID = "unit_id",
  GRADE_ID = "grade_id",
  ACADEMIC_YEAR_ID = "academic_year_id",
  SEARCH = "search",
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

export enum CorrectionQuery {
  SCOPE = "scope",
  VIEW = "view",
  PAGE = "page",
  SIZE = "size",
}

export const classAttendanceCorrectionPath = (classId: string): AttendanceCorrectionPath => `${attendanceBase(classId)}/corrections`;
export const attendanceCorrectionsPath = (params: Partial<Record<CorrectionQuery, string>>): AttendanceCorrectionPath =>
  `${ApiPath.ATTENDANCE_CORRECTIONS}?${new URLSearchParams(Object.entries(params).filter(([, value]) => value !== undefined && value !== ""))}`;
export const attendanceCorrectionCountsPath = (): AttendanceCorrectionPath => `${ApiPath.ATTENDANCE_CORRECTIONS}/counts`;
export const attendanceCorrectionsSeenPath = (): AttendanceCorrectionPath => `${ApiPath.ATTENDANCE_CORRECTIONS}/seen`;
export const attendanceCorrectionActionPath = (id: string, action: "approve" | "reject" | "cancel"): AttendanceCorrectionPath =>
  `${ApiPath.ATTENDANCE_CORRECTIONS}/${encodeURIComponent(id)}/${action}`;

export type AttendanceOverviewPath = `${ApiPath.ATTENDANCE_OVERVIEW}?${string}`;

export type OverviewFilters = { unitId?: string; gradeId?: string };

// A unit or a grade narrows the school; left out, the whole school is asked for.
export const attendanceOverviewPath = (from: string, to: string, filters: OverviewFilters = {}): AttendanceOverviewPath =>
  `${ApiPath.ATTENDANCE_OVERVIEW}?${new URLSearchParams({
      [AttendanceQuery.FROM]: from,
      [AttendanceQuery.TO]: to,
    ...(filters.unitId ? { [AttendanceQuery.UNIT_ID]: filters.unitId } : {}),
    ...(filters.gradeId ? { [AttendanceQuery.GRADE_ID]: filters.gradeId } : {}),
  })}`;

export type AttendanceAuditPath = `${ApiPath.ATTENDANCE_AUDIT}?${string}`;

// Empty filters are left out, so the server sees only what the user chose.
export const attendanceAuditPath = (params: Partial<Record<AttendanceQuery, string>>): AttendanceAuditPath =>
  `${ApiPath.ATTENDANCE_AUDIT}?${new URLSearchParams(Object.entries(params).filter(([, value]) => value !== undefined && value !== ""))}`;

export type HolidayPath = `${ApiPath.SCHOOL_HOLIDAYS}/${string}`;

export const holidayPath = (id: string): HolidayPath => `${ApiPath.SCHOOL_HOLIDAYS}/${encodeURIComponent(id)}`;

export type GuardianPortalPeriodPath = `${ApiPath.GUARDIAN_PORTAL_PERIODS}/${string}`;
export const guardianPortalPeriodPath = (id: string): GuardianPortalPeriodPath => `${ApiPath.GUARDIAN_PORTAL_PERIODS}/${encodeURIComponent(id)}`;

export type SchoolHourPath = `${ApiPath.SCHOOL_HOURS}/${string}`;

export const schoolHourPath = (id: string): SchoolHourPath => `${ApiPath.SCHOOL_HOURS}/${encodeURIComponent(id)}`;

export type ObservationPath =
  | `${ApiPath.OBSERVATION_DEFINITIONS}/${string}`
  | `${ApiPath.OBSERVATION_ASSIGNMENTS}/${string}`
  | `${ApiPath.OBSERVATION_ASSIGNMENTS}?${string}`
  | `${ApiPath.OBSERVATION_AUDIT}?${string}`
  | `/api/students/${string}`;

const segment = encodeURIComponent;

export const observationDefinitionPath = (id: string): ObservationPath => `${ApiPath.OBSERVATION_DEFINITIONS}/${segment(id)}`;
export const observationPublishPath = (id: string): ObservationPath => `${ApiPath.OBSERVATION_DEFINITIONS}/${segment(id)}/publish`;
export const observationAssignmentPath = (id: string): ObservationPath => `${ApiPath.OBSERVATION_ASSIGNMENTS}/${segment(id)}`;
export const observationCancelPath = (id: string): ObservationPath => `${ApiPath.OBSERVATION_ASSIGNMENTS}/${segment(id)}/cancel`;
export const observationDraftPath = (id: string): ObservationPath => `${ApiPath.OBSERVATION_ASSIGNMENTS}/${segment(id)}/fedc`;
export const observationCompletePath = (id: string): ObservationPath => `${ApiPath.OBSERVATION_ASSIGNMENTS}/${segment(id)}/fedc/complete`;
export const studentSupportTeachersPath = (studentId: string): ObservationPath => `/api/students/${segment(studentId)}/support-teachers`;
export const studentFedcHistoryPath = (studentId: string): ObservationPath => `/api/students/${segment(studentId)}/fedc-observations`;

export enum ObservationQuery {
  STATUS = "status",
  PAGE = "page",
  SIZE = "size",
}

// Empty filters are left out, so the server sees only what the user chose.
export const observationListPath = (params: Partial<Record<ObservationQuery, string>>): ObservationPath =>
  `${ApiPath.OBSERVATION_ASSIGNMENTS}?${new URLSearchParams(Object.entries(params).filter(([, value]) => value !== undefined && value !== ""))}`;

export enum ObservationAuditQuery {
  FROM = "from",
  TO = "to",
  ACTION = "action",
  SEARCH = "search",
  PAGE = "page",
  SIZE = "size",
}

// Empty filters are left out, so the server sees only what the user chose.
export const observationAuditPath = (params: Partial<Record<ObservationAuditQuery, string>>): ObservationPath =>
  `${ApiPath.OBSERVATION_AUDIT}?${new URLSearchParams(Object.entries(params).filter(([, value]) => value !== undefined && value !== ""))}`;

export type IepPath =
  | `${ApiPath.IEP_STUDENTS}/${string}`
  | `${ApiPath.IEP_STUDENTS}?${string}`
  | `/api/iep/plans/${string}`
  | `/api/iep/goals/${string}`
  | `/api/iep/attachments/${string}`
  | `/api/iep/report-queue?${string}`
  | `/api/iep/report-queue/periods?${string}`
  | `/api/iep/weeks/${string}`
  | `/api/iep/week-scores${string}`
  | `/api/iep/week-plans/${string}`
  | `/api/iep/week-submit${string}`
  | `/api/iep/week-review${string}`
  | `/api/iep/week-narrative${string}`
  | `/api/iep/week-photos${string}`
  | `/api/iep/weeks?${string}`
  | `/api/iep/notes/${string}`
  | `/api/iep/reports/${string}`
  | `/api/iep/programs/${string}`
  | `/api/iep/program-notes/${string}`
  | `/api/iep/narrative-templates`
  | `/api/iep/revision-items/${string}`
  | `/api/iep/narrative-templates?${string}`
  | `/api/iep/narrative-templates/${string}`
  | `/api/iep/catalog`
  | `/api/iep/catalog?${string}`
  | `/api/iep/catalog/${string}`;

export const iepStudentProgramsPath = (studentId: string): IepPath => `${iepStudentPath(studentId)}/programs`;
export const iepProgramPath = (programId: string): IepPath => `/api/iep/programs/${encodeURIComponent(programId)}`;
export const iepProgramPdfPath = (programId: string): IepPath => `${iepProgramPath(programId)}/pdf`;
export const iepProgramSectionPath = (programId: string, section: string): IepPath => `${iepProgramPath(programId)}/sections/${encodeURIComponent(section)}`;
export const iepProgramCommandPath = (programId: string): IepPath => `${iepProgramPath(programId)}/commands`;
export const iepProgramNotesPath = (programId: string): IepPath => `${iepProgramPath(programId)}/notes`;
export const iepProgramNotePath = (noteId: string): IepPath => `/api/iep/program-notes/${encodeURIComponent(noteId)}`;
export const iepProgramNoteResolvePath = (noteId: string): IepPath => `${iepProgramNotePath(noteId)}/resolve`;
export const iepCatalogPath = (params: { kind?: string; includeInactive?: boolean } = {}): IepPath => {
  const query = new URLSearchParams();
  if (params.kind) query.set("kind", params.kind);
  if (params.includeInactive) query.set("include_inactive", "true");
  return query.size === 0 ? "/api/iep/catalog" : `/api/iep/catalog?${query}`;
};
export const iepNarrativeTemplatesPath = (): IepPath => "/api/iep/narrative-templates";
export const iepNarrativeTemplatePath = (score: number): IepPath => `/api/iep/narrative-templates/${String(score)}`;
export const iepCatalogItemPath = (id: string): IepPath => `/api/iep/catalog/${encodeURIComponent(id)}`;
export const iepCatalogActivePath = (id: string): IepPath => `${iepCatalogItemPath(id)}/active`;

export enum IepQuery {
  PLAN_STATUS = "plan_status",
  QUEUE = "queue",
  SEARCH = "search",
  PAGE = "page",
  SIZE = "size",
}

export type IepOverviewPath = "/api/iep/overview";
export type IepWorkPath = "/api/iep/work";
export const iepWorkPath = (): IepWorkPath => "/api/iep/work";
export type IepWeeksPath = "/api/iep/weeks";
export const iepWeeksPath = (): IepWeeksPath => "/api/iep/weeks";
// The weeks of one semester, and one week to change.
export const iepSemesterWeeksPath = (semesterId: string): IepPath => `/api/iep/weeks?${new URLSearchParams({ semester_id: semesterId })}`;
export const iepWeekPath = (weekId: string): IepPath => `/api/iep/weeks/${encodeURIComponent(weekId)}`;
export type IepCountsPath = "/api/iep/queue-counts";
export const iepQueueCountsPath = (): IepCountsPath => "/api/iep/queue-counts";
export const iepStudentsPath = (params: Partial<Record<IepQuery, string>>): IepPath =>
  `${ApiPath.IEP_STUDENTS}?${new URLSearchParams(Object.entries(params).filter(([, value]) => value !== undefined && value !== ""))}`;
export const iepStudentPath = (studentId: string): IepPath => `${ApiPath.IEP_STUDENTS}/${encodeURIComponent(studentId)}`;
// Everything that is written or read for one period goes through the plan of that period.
export const iepStudentProgressPath = (studentId: string): IepPath => `${iepStudentPath(studentId)}/progress`;
export const iepStudentPlansPath = (studentId: string): IepPath => `${iepStudentPath(studentId)}/plans`;
export const iepPlanReadPath = (planId: string): IepPath => `/api/iep/plans/${encodeURIComponent(planId)}`;
export const iepGoalsPath = (planId: string): IepPath => `${iepPlanReadPath(planId)}/goals`;
export const iepGoalsBatchPath = (planId: string): IepPath => `${iepGoalsPath(planId)}/batch`;
export const iepReadinessPath = (planId: string): IepPath => `${iepPlanReadPath(planId)}/readiness`;
export const iepGoalVersionsPath = (goalId: string): IepPath => `/api/iep/goals/${encodeURIComponent(goalId)}/versions`;
export const iepNotesPath = (planId: string): IepPath => `${iepPlanReadPath(planId)}/notes`;
export const iepNotePath = (noteId: string): IepPath => `/api/iep/notes/${encodeURIComponent(noteId)}`;
export const iepNoteResolvePath = (noteId: string): IepPath => `${iepNotePath(noteId)}/resolve`;
export const iepGoalReviewPath = (goalId: string): IepPath => `/api/iep/goals/${encodeURIComponent(goalId)}/review`;
export const iepGoalReopenPath = (goalId: string): IepPath => `/api/iep/goals/${encodeURIComponent(goalId)}/reopen`;

export enum IepReportQuery {
  REPORT_TYPE = "report_type",
  STATUS = "status",
  QUEUE = "queue",
  PERIOD_START = "period_start",
  PAGE = "page",
  SIZE = "size",
}

const reportQuery = (params: Partial<Record<IepReportQuery, string>>) => new URLSearchParams(Object.entries(params).filter(([, value]) => value !== undefined && value !== ""));
export const iepStudentReportsPath = (studentId: string, params: Partial<Record<IepReportQuery, string>> = {}): IepPath => `${iepStudentPath(studentId)}/reports?${reportQuery(params)}`;
export const iepReportQueuePath = (params: Partial<Record<IepReportQuery, string>> = {}): IepPath => `/api/iep/report-queue?${reportQuery(params)}`;
export const iepWeekScoresPath = (week?: string): IepPath => `/api/iep/week-scores${week ? `?week_starting=${encodeURIComponent(week)}` : ""}`;
export const iepWeekSendPath = (week?: string): IepPath => `/api/iep/week-submit${week ? `?week_starting=${encodeURIComponent(week)}` : ""}`;
export const iepWeekPhotosPath = (week?: string): IepPath => `/api/iep/week-photos${week ? `?week_starting=${encodeURIComponent(week)}` : ""}`;
export const iepWeekPhotoStudentsPath = (): IepPath => "/api/iep/week-photos/students";
export const iepWeekPhotoRemovePath = (week: string, key: string): IepPath => `/api/iep/week-photos?week_starting=${encodeURIComponent(week)}&key=${encodeURIComponent(key)}`;
export const iepWeekReviewPath = (week?: string): IepPath => `/api/iep/week-review${week ? `?week_starting=${encodeURIComponent(week)}` : ""}`;
export const iepWeekReviewDecisionPath = (): IepPath => "/api/iep/week-review/decision";
export const iepWeekSubmitPath = (planId: string, week: string): IepPath => `${iepPlanReadPath(planId)}/week-plans/${encodeURIComponent(week)}/submit`;
export const iepOverviewPath = (): IepOverviewPath => "/api/iep/overview";
export const iepReportPeriodsPath = (type: string): IepPath => `/api/iep/report-queue/periods?${reportQuery({ [IepReportQuery.REPORT_TYPE]: type })}`;
export const iepReportPath = (reportId: string): IepPath => `/api/iep/reports/${encodeURIComponent(reportId)}`;
export const iepReportGuardianPreviewPdfPath = (reportId: string): IepPath => `${iepReportGuardianPreviewPath(reportId)}/pdf`;
export const iepReportGuardianPreviewPath = (reportId: string): IepPath => `${iepReportPath(reportId)}/guardian-preview`;
export const iepReportDeliveryPath = (reportId: string): IepPath => `${iepReportPath(reportId)}/delivery`;
export const iepNarrativePath = (reportId: string): IepPath => `${iepReportPath(reportId)}/narrative`;
export const iepNarrativeReviewsPath = (reportId: string): IepPath => `${iepNarrativePath(reportId)}/reviews`;
export const iepNarrativeSectionPath = (reportId: string, part: string, action: "" | "done" | "reopen" = ""): IepPath => `${iepNarrativePath(reportId)}/sections/${encodeURIComponent(part)}${action ? `/${action}` : ""}`;
export const iepNarrativeDecisionPath = (reportId: string): IepPath => `${iepNarrativePath(reportId)}/decision`;

export enum IepEvidenceQuery {
  WEEK_STARTING = "week_starting",
  PAGE = "page",
  SIZE = "size",
}

const query = (params: Partial<Record<IepEvidenceQuery, string>>) => new URLSearchParams(Object.entries(params).filter(([, value]) => value !== undefined && value !== ""));
export const iepEvidencePath = (planId: string): IepPath => `${iepPlanReadPath(planId)}/evidence`;
export const iepWeekGoalsPath = (planId: string, week: string): IepPath => `${iepPlanReadPath(planId)}/weeks/${encodeURIComponent(week)}/goals`;
export const iepEvidenceWeekPath = (planId: string, week: string): IepPath => `${iepEvidencePath(planId)}?${query({ [IepEvidenceQuery.WEEK_STARTING]: week })}`;
export const iepEvidenceWeeksPath = (planId: string): IepPath => `${iepEvidencePath(planId)}/weeks`;
export const iepAttachmentsPath = (planId: string): IepPath => `${iepEvidencePath(planId)}/attachments`;
export const iepAttachmentPath = (attachmentId: string): IepPath => `/api/iep/attachments/${encodeURIComponent(attachmentId)}`;
export const iepEvidenceSubmitPath = (planId: string): IepPath => `${iepEvidencePath(planId)}/submit`;
export const iepEvidenceVersionsPath = (planId: string, week: string): IepPath => `${iepEvidencePath(planId)}/versions?${query({ [IepEvidenceQuery.WEEK_STARTING]: week })}`;
export const iepEvidenceVersionPath = (planId: string, number: number, week: string): IepPath => `${iepEvidencePath(planId)}/versions/${number}?${query({ [IepEvidenceQuery.WEEK_STARTING]: week })}`;
export const iepEvidenceRestorePath = (planId: string, number: number): IepPath => `${iepEvidencePath(planId)}/versions/${number}/restore`;

export type ApiUrl =
  | ApiPath
  | NotificationPath
  | IepPath
  | IepCountsPath
  | IepWeeksPath
  | IepWorkPath
  | IepOverviewPath
  | ClassesPath
  | ClassStudentsPath
  | ClassRosterPath
  | ClassTeachersPath
  | ClassAttentionPath
  | ClassSubjectsPath
  | ClassReportPath
  | ClassReportProgressPath
  | GradeSubjectsPath
  | UnitReviewChainPath
  | UnitReportScalePath
  | UnitScaleLevelsPath
  | UnitSubjectScalesPath
  | UnitReviewCandidatesPath
  | ClassReviewChainPath
  | ClassReviewChainQueryPath
  | ClassReviewCandidatesPath
  | ClassReportTrackerPath
  | NarrativeBatchPath
  | MidReportPath
  | SubjectMergePath
  | GradeReportSectionsPath
  | GradeReportSectionsOrderPath
  | ReportSectionPath
  | MtssPath
  | ClassAttendancePath
  | AttendanceOverviewPath
  | AttendanceAuditPath
  | AttendanceCorrectionPath
  | HolidayPath
  | SchoolHourPath
  | GuardianPortalPeriodPath
  | DirectoryPath
  | ObservationPath;

export enum SsoQuery {
  RETURN_TO = "returnTo",
}

export enum HubPath {
  REFRESH = "/auth/refresh",
}

// The Hub asks for this header so a refresh can never come from a plain form post.
export const HUB_REQUEST_HEADER = { "X-Requested-With": "mws" } as const;

// The guardian portal has its own session, so it never goes through the Hub token refresh.
export enum GuardianApiPath {
  LINK_REQUEST = "/api/guardian-auth/link/request",
  LINK = "/api/guardian-auth/link",
  LOGOUT = "/api/guardian-auth/logout",
  ME = "/api/guardian-auth/me",
  PORTAL_STATUS = "/api/guardian-auth/portal-status",
  REPORTS = "/api/guardian/reports",
  MONTHLY_REPORTS = "/api/guardian/monthly-reports",
  MID_REPORTS = "/api/guardian/mid-semester-reports",
  SEMESTER_REPORTS = "/api/guardian/semester-reports",
}

export type GuardianUrl =
  | GuardianApiPath
  | `${GuardianApiPath.REPORTS}/${string}`
  | `${GuardianApiPath.REPORTS}?${string}`
  | `${GuardianApiPath.MONTHLY_REPORTS}/${string}`
  | `${GuardianApiPath.MONTHLY_REPORTS}?${string}`
  | `${GuardianApiPath.MID_REPORTS}/${string}`
  | `${GuardianApiPath.MID_REPORTS}?${string}`
  | `${GuardianApiPath.SEMESTER_REPORTS}/${string}`
  | `${GuardianApiPath.SEMESTER_REPORTS}?${string}`;

export const guardianReportsPath = (studentId?: string): GuardianUrl =>
  studentId ? `${GuardianApiPath.REPORTS}?${new URLSearchParams({ student_id: studentId })}` : GuardianApiPath.REPORTS;
export const guardianReportPath = (id: string): GuardianUrl => `${GuardianApiPath.REPORTS}/${encodeURIComponent(id)}`;
export const guardianReportPhotoPath = (id: string, photoId: string): GuardianUrl => `${GuardianApiPath.REPORTS}/${encodeURIComponent(id)}/photos/${encodeURIComponent(photoId)}`;
export const guardianReportPdfPath = (id: string): GuardianUrl => `${GuardianApiPath.REPORTS}/${encodeURIComponent(id)}/pdf`;
// The monthly report of the class of a child, in its own copy.
export const guardianMonthlyReportsPath = (studentId?: string): GuardianUrl =>
  studentId ? `${GuardianApiPath.MONTHLY_REPORTS}?${new URLSearchParams({ student_id: studentId })}` : GuardianApiPath.MONTHLY_REPORTS;
export const guardianMonthlyReportPath = (id: string): GuardianUrl => `${GuardianApiPath.MONTHLY_REPORTS}/${encodeURIComponent(id)}`;
export const guardianMonthlyReportPdfPath = (id: string): GuardianUrl => `${GuardianApiPath.MONTHLY_REPORTS}/${encodeURIComponent(id)}/pdf`;
export const guardianMonthlyAcknowledgePath = (id: string): GuardianUrl => `${GuardianApiPath.MONTHLY_REPORTS}/${encodeURIComponent(id)}/acknowledge`;
export const guardianMonthlyPhotoPath = (id: string, photoId: string): GuardianUrl => `${GuardianApiPath.MONTHLY_REPORTS}/${encodeURIComponent(id)}/photos/${encodeURIComponent(photoId)}`;
// The Mid Semester or the Semester report of the class of a child, in its own copy: the PDF of the school is what the guardian reads.
const guardianPeriodBase = (kind: PeriodKind) => (kind === PeriodKind.SEMESTER ? GuardianApiPath.SEMESTER_REPORTS : GuardianApiPath.MID_REPORTS);
export const guardianMidReportsPath = (studentId?: string, kind: PeriodKind = PeriodKind.MID_SEMESTER): GuardianUrl =>
  studentId ? `${guardianPeriodBase(kind)}?${new URLSearchParams({ student_id: studentId })}` : guardianPeriodBase(kind);
export const guardianMidReportPath = (id: string, kind: PeriodKind = PeriodKind.MID_SEMESTER): GuardianUrl => `${guardianPeriodBase(kind)}/${encodeURIComponent(id)}`;
export const guardianMidReportPdfPath = (id: string, kind: PeriodKind = PeriodKind.MID_SEMESTER): GuardianUrl => `${guardianPeriodBase(kind)}/${encodeURIComponent(id)}/pdf`;
export const guardianMidReportPhotoPath = (id: string, photoId: string, kind: PeriodKind = PeriodKind.MID_SEMESTER): GuardianUrl => `${guardianPeriodBase(kind)}/${encodeURIComponent(id)}/photos/${encodeURIComponent(photoId)}`;
export const guardianMidReportViewPath = (id: string, kind: PeriodKind = PeriodKind.MID_SEMESTER): string => `${guardianMidReportPdfPath(id, kind)}?inline=1#toolbar=0&navpanes=0&scrollbar=0&view=FitH`;
export const guardianMidAcknowledgePath = (id: string, kind: PeriodKind = PeriodKind.MID_SEMESTER): GuardianUrl => `${guardianPeriodBase(kind)}/${encodeURIComponent(id)}/acknowledge`;
export const guardianAcknowledgePath = (id: string): GuardianUrl => `${GuardianApiPath.REPORTS}/${encodeURIComponent(id)}/acknowledge`;

export const iepReportNoticesResendPath = (reportId: string): IepPath => `${iepReportPath(reportId)}/notices/resend`;
export const iepReportPublishPath = (reportId: string): IepPath => `${iepReportPath(reportId)}/publish`;
export const iepReportPublicationsPath = (reportId: string): IepPath => `${iepReportPath(reportId)}/publications`;

export const iepProgressPath = (planId: string): IepPath => `${iepPlanReadPath(planId)}/progress`;

export const iepReportCoveragePath = (planId: string): IepPath => `${iepPlanReadPath(planId)}/coverage`;

export const iepGoalPath = (goalId: string, lifecycleVersion: number): IepPath => `/api/iep/goals/${encodeURIComponent(goalId)}?expected_lifecycle_version=${lifecycleVersion}`;
export const iepEvidenceDiscardPath = (planId: string, week: string, version: number): IepPath =>
  `${iepEvidencePath(planId)}?${new URLSearchParams({ week_starting: week, expected_version: String(version) })}`;

export type ClassRosterPath = `${ApiPath.CLASSES}/${string}/roster${string}`;
export type ClassTeachersPath = `${ApiPath.CLASSES}/${string}/teachers`;
export type ClassAttentionPath = `${ApiPath.CLASSES}/${string}/attention`;
export type ClassSubjectsPath = `${ApiPath.CLASSES}/${string}/subjects`;
export type SubjectMergePath = `/api/subjects/${string}/merge`;
export const subjectMergePath = (subjectId: string): SubjectMergePath => `/api/subjects/${encodeURIComponent(subjectId)}/merge`;
// The parts of the Monthly report of a grade.
export type GradeReportSectionsPath = `/api/grades/${string}/report-sections`;
export const gradeReportSectionsPath = (gradeId: string): GradeReportSectionsPath => `/api/grades/${encodeURIComponent(gradeId)}/report-sections`;
export type GradeReportSectionsOrderPath = `/api/grades/${string}/report-sections/order`;
export const gradeReportSectionsOrderPath = (gradeId: string): GradeReportSectionsOrderPath => `/api/grades/${encodeURIComponent(gradeId)}/report-sections/order`;
export type ReportSectionPath = `/api/report-sections/${string}`;
export const reportSectionPath = (sectionId: string): ReportSectionPath => `/api/report-sections/${encodeURIComponent(sectionId)}`;
export type NarrativeBatchPath = `${ApiPath.CLASS_REPORTS}/narratives/approve`;
export const narrativesApprovePath = (): NarrativeBatchPath => `${ApiPath.CLASS_REPORTS}/narratives/approve`;
export type ClassReportTrackerPath = `${ApiPath.CLASS_REPORTS}/tracker?${string}`;
export const classReportTrackerPath = (month: string): ClassReportTrackerPath => `${ApiPath.CLASS_REPORTS}/tracker?${new URLSearchParams({ month })}`;
export type UnitReviewChainPath = `${ApiPath.UNITS}/${string}/review-chain`;
export const unitReviewChainPath = (unitId: string): UnitReviewChainPath => `${ApiPath.UNITS}/${encodeURIComponent(unitId)}/review-chain`;
export type UnitReportScalePath = `${ApiPath.UNITS}/${string}/report-scale`;
export const unitReportScalePath = (unitId: string): UnitReportScalePath => `${ApiPath.UNITS}/${encodeURIComponent(unitId)}/report-scale`;
export type UnitSubjectScalesPath = `${ApiPath.UNITS}/${string}/subject-scales`;
export type UnitScaleLevelsPath = `${ApiPath.UNITS}/${string}/scale-levels`;
export const unitScaleLevelsPath = (unitId: string): UnitScaleLevelsPath => `${ApiPath.UNITS}/${encodeURIComponent(unitId)}/scale-levels`;
export const unitSubjectScalesPath = (unitId: string): UnitSubjectScalesPath => `${ApiPath.UNITS}/${encodeURIComponent(unitId)}/subject-scales`;
export type UnitReviewCandidatesPath = `${ApiPath.UNITS}/${string}/review-candidates?kind=${string}`;
export const unitReviewCandidatesPath = (unitId: string, kind: string): UnitReviewCandidatesPath => `${ApiPath.UNITS}/${encodeURIComponent(unitId)}/review-candidates?kind=${encodeURIComponent(kind)}`;
export type ClassReviewChainPath = `${ApiPath.CLASSES}/${string}/review-chain`;
export const classReviewChainPath = (classId: string): ClassReviewChainPath => `${ApiPath.CLASSES}/${encodeURIComponent(classId)}/review-chain`;
export type ClassReviewChainQueryPath = `${ClassReviewChainPath}?kind=${string}`;
export const classReviewChainQueryPath = (classId: string, kind: string): ClassReviewChainQueryPath => `${classReviewChainPath(classId)}?kind=${encodeURIComponent(kind)}`;
export type ClassReviewCandidatesPath = `${ApiPath.CLASSES}/${string}/review-candidates?kind=${string}`;
export const classReviewCandidatesPath = (classId: string, kind: string): ClassReviewCandidatesPath => `${ApiPath.CLASSES}/${encodeURIComponent(classId)}/review-candidates?kind=${encodeURIComponent(kind)}`;
export type GradeSubjectsPath = `${ApiPath.GRADES}/${string}/subjects`;
export const gradeSubjectsPath = (gradeId: string): GradeSubjectsPath => `${ApiPath.GRADES}/${encodeURIComponent(gradeId)}/subjects`;
// The Mid Semester report of a class: the report of the first half of a semester, by the pillars of the philosophy of the school.
export type MidReportPath = `${ApiPath.CLASSES}/${string}/${string}/${string}`;
export const midReportPath = (classId: string, semesterId: string, kind: PeriodKind = PeriodKind.MID_SEMESTER): MidReportPath => `${ApiPath.CLASSES}/${encodeURIComponent(classId)}/${PERIOD_KIND_CONFIG[kind].apiSegment}/${encodeURIComponent(semesterId)}`;
export const midReportOverviewPath = (classId: string, semesterId: string, kind: PeriodKind = PeriodKind.MID_SEMESTER): MidReportPath => `${midReportPath(classId, semesterId, kind)}/overview`;
export const midReportActivityPath = (classId: string, semesterId: string, subjectId: string, kind: PeriodKind = PeriodKind.MID_SEMESTER): MidReportPath => `${midReportPath(classId, semesterId, kind)}/activities/${encodeURIComponent(subjectId)}`;
export const midReportStudentPath = (classId: string, semesterId: string, studentId: string, kind: PeriodKind = PeriodKind.MID_SEMESTER): MidReportPath => `${midReportPath(classId, semesterId, kind)}/students/${encodeURIComponent(studentId)}`;
export const midReportStudentActivityPath = (classId: string, semesterId: string, studentId: string, subjectId: string, kind: PeriodKind = PeriodKind.MID_SEMESTER): MidReportPath => `${midReportStudentPath(classId, semesterId, studentId, kind)}/activities/${encodeURIComponent(subjectId)}`;
export const midReportPhotosPath = (classId: string, semesterId: string, studentId: string, subjectId: string, kind: PeriodKind = PeriodKind.MID_SEMESTER): MidReportPath => `${midReportStudentActivityPath(classId, semesterId, studentId, subjectId, kind)}/photos`;
export const midReportPhotoPath = (classId: string, semesterId: string, studentId: string, subjectId: string, photoId: string, kind: PeriodKind = PeriodKind.MID_SEMESTER): MidReportPath => `${midReportPhotosPath(classId, semesterId, studentId, subjectId, kind)}/${encodeURIComponent(photoId)}`;
// The Gallery of an event of the narrative (Excellence) for one student.
export const midReportEventPhotosPath = (classId: string, semesterId: string, studentId: string, eventId: string, kind: PeriodKind): MidReportPath => `${midReportStudentPath(classId, semesterId, studentId, kind)}/events/${encodeURIComponent(eventId)}/photos`;
export const midReportEventPhotoPath = (classId: string, semesterId: string, studentId: string, eventId: string, photoId: string, kind: PeriodKind): MidReportPath => `${midReportEventPhotosPath(classId, semesterId, studentId, eventId, kind)}/${encodeURIComponent(photoId)}`;
// The two photos of a student in the Mid Semester report that are not in a gallery: the one of the cover, and the one of the Life @ Millennia WS page.
export enum MidPhotoSlot {
  FORMAL = "formal",
  SIGNATURE = "signature",
}
export const midReportDeliveryPath = (classId: string, semesterId: string, kind: PeriodKind = PeriodKind.MID_SEMESTER): MidReportPath => `${midReportPath(classId, semesterId, kind)}/delivery`;
export const midReportResendPath = (classId: string, semesterId: string, kind: PeriodKind = PeriodKind.MID_SEMESTER): MidReportPath => `${midReportPath(classId, semesterId, kind)}/notices/resend`;
export const midReportPublicationsPath = (classId: string, semesterId: string, studentId: string, kind: PeriodKind = PeriodKind.MID_SEMESTER): MidReportPath => `${midReportStudentPath(classId, semesterId, studentId, kind)}/publications`;
export const midReportMainPhotoPath = (classId: string, semesterId: string, studentId: string, slot: MidPhotoSlot, kind: PeriodKind = PeriodKind.MID_SEMESTER): MidReportPath => `${midReportStudentPath(classId, semesterId, studentId, kind)}/photos/${slot}`;
// The same PDF, for the page that shows it.
export const midReportSheetPreviewPath = (classId: string, semesterId: string, studentId: string, kind: PeriodKind = PeriodKind.MID_SEMESTER): string => `${midReportStudentPath(classId, semesterId, studentId, kind)}/sheet/pdf?inline=1#toolbar=0&navpanes=0&scrollbar=0&view=FitH`;
// The PDF as the guardians get it (never marked a draft), for the staff to look at in the page.
export const midReportGuardianPreviewPath = (classId: string, semesterId: string, studentId: string, kind: PeriodKind = PeriodKind.MID_SEMESTER): string => `${midReportStudentPath(classId, semesterId, studentId, kind)}/sheet/pdf?inline=1&family=1#toolbar=0&navpanes=0&scrollbar=0&view=FitH`;
export const midReportGuardianPdfPath = (classId: string, semesterId: string, studentId: string, kind: PeriodKind = PeriodKind.MID_SEMESTER): string => `${midReportStudentPath(classId, semesterId, studentId, kind)}/sheet/pdf?family=1`;
export const midReportSheetPdfPath = (classId: string, semesterId: string, studentId: string, kind: PeriodKind = PeriodKind.MID_SEMESTER): MidReportPath => `${midReportStudentPath(classId, semesterId, studentId, kind)}/sheet/pdf`;

export type ClassReportPath = `${ApiPath.CLASSES}/${string}/monthly-reports/${string}`;
// A narrative is addressed by the month of a monthly report, or by the semester of a Mid Semester or a Semester report.
export const classNarrativesPath = (classId: string): MidReportPath => `${ApiPath.CLASSES}/${encodeURIComponent(classId)}/narratives/status` as MidReportPath;
const narrativeBase = (classId: string, key: string, kind: NarrativeKind): MidReportPath => (kind === NarrativeKind.MONTHLY ? reportPath(classId, key) : midReportPath(classId, key, kind as unknown as PeriodKind));
export const classNarrativePath = (classId: string, key: string, kind: NarrativeKind = NarrativeKind.MONTHLY): MidReportPath => `${narrativeBase(classId, key, kind)}/narrative`;
export type NotificationPath = `${ApiPath.NOTIFICATIONS}${string}`;
export const notificationReportAttentionPath: NotificationPath = `${ApiPath.NOTIFICATIONS}/report-attention`;
export const notificationClassAttentionPath = (classId: string): NotificationPath => `${ApiPath.NOTIFICATIONS}/classes/${encodeURIComponent(classId)}/attention`;
export const notificationReadReportPath: NotificationPath = `${ApiPath.NOTIFICATIONS}/read-report`;
export const notificationReadAllPath: NotificationPath = `${ApiPath.NOTIFICATIONS}/read-all`;
export const classNarrativeSubjectPath = (classId: string, key: string, subjectId: string, kind: NarrativeKind = NarrativeKind.MONTHLY): MidReportPath => `${classNarrativePath(classId, key, kind)}/subjects/${encodeURIComponent(subjectId)}`;
export const classNarrativeLearningObjectivesPath = (classId: string, key: string): MidReportPath => `${classNarrativePath(classId, key, NarrativeKind.MONTHLY)}/learning-objectives`;
export const classNarrativeDonePath = (classId: string, key: string, subjectId: string, kind: NarrativeKind = NarrativeKind.MONTHLY): MidReportPath => `${classNarrativeSubjectPath(classId, key, subjectId, kind)}/done`;
export const classNarrativeNoLearningObjectivesPath = (classId: string, key: string, subjectId: string): MidReportPath => `${classNarrativeSubjectPath(classId, key, subjectId, NarrativeKind.MONTHLY)}/no-learning-objectives`;
export const classNarrativeReopenPath = (classId: string, key: string, subjectId: string, kind: NarrativeKind = NarrativeKind.MONTHLY): MidReportPath => `${classNarrativeSubjectPath(classId, key, subjectId, kind)}/reopen`;
export const classNarrativeEventsPath = (classId: string, key: string, kind: NarrativeKind): MidReportPath => `${classNarrativePath(classId, key, kind)}/events`;
export const classNarrativeEventPath = (classId: string, key: string, eventId: string, kind: NarrativeKind): MidReportPath => `${classNarrativeEventsPath(classId, key, kind)}/${encodeURIComponent(eventId)}`;
export const classNarrativeSummaryPath = (classId: string, key: string, kind: NarrativeKind = NarrativeKind.MONTHLY): MidReportPath => `${classNarrativePath(classId, key, kind)}/summary`;
export const classNarrativeSummaryDonePath = (classId: string, key: string, kind: NarrativeKind = NarrativeKind.MONTHLY): MidReportPath => `${classNarrativeSummaryPath(classId, key, kind)}/done`;
export const classNarrativePhotosDonePath = (classId: string, key: string, kind: NarrativeKind = NarrativeKind.MONTHLY): MidReportPath => `${classNarrativePath(classId, key, kind)}/photos/done`;
export const classNarrativePhotosReopenPath = (classId: string, key: string, kind: NarrativeKind = NarrativeKind.MONTHLY): MidReportPath => `${classNarrativePath(classId, key, kind)}/photos/reopen`;
export const classNarrativeSummaryReopenPath = (classId: string, key: string, kind: NarrativeKind = NarrativeKind.MONTHLY): MidReportPath => `${classNarrativeSummaryPath(classId, key, kind)}/reopen`;
export const classNarrativeDecisionPath = (classId: string, key: string, kind: NarrativeKind = NarrativeKind.MONTHLY): MidReportPath => `${classNarrativePath(classId, key, kind)}/decision`;
export const classNarrativeReturnPath = (classId: string, key: string, kind: NarrativeKind = NarrativeKind.MONTHLY): MidReportPath => `${classNarrativePath(classId, key, kind)}/return`;
export const classNarrativeEditsPath = (classId: string, key: string, kind: NarrativeKind = NarrativeKind.MONTHLY): MidReportPath => `${narrativeBase(classId, key, kind)}/custom-edits`;
export const classNarrativeCustomPath = (classId: string, key: string, studentId: string, kind: NarrativeKind = NarrativeKind.MONTHLY): MidReportPath => `${narrativeBase(classId, key, kind)}/students/${encodeURIComponent(studentId)}/custom`;
export const classNarrativeResetPath = (classId: string, key: string, studentId: string, kind: NarrativeKind = NarrativeKind.MONTHLY): MidReportPath => `${classNarrativeCustomPath(classId, key, studentId, kind)}/reset`;
export const classNarrativeReviewsPath = (classId: string, key: string, kind: NarrativeKind = NarrativeKind.MONTHLY): MidReportPath => `${classNarrativePath(classId, key, kind)}/reviews`;
export const classNarrativeRevisionItemPath = (classId: string, key: string, reviewId: string, itemIndex: number, kind: NarrativeKind = NarrativeKind.MONTHLY): MidReportPath => `${classNarrativePath(classId, key, kind)}/revision-items/${encodeURIComponent(reviewId)}/${itemIndex}`;
export const classReportSheetPath = (classId: string, month: string, studentId: string): ClassReportPath => `${classReportStudentPath(classId, month, studentId)}/sheet`;
export const classReportSheetPdfPath = (classId: string, month: string, studentId: string): ClassReportPath => `${classReportSheetPath(classId, month, studentId)}/pdf`;
export const classReportPhotosPath = (classId: string, month: string, studentId: string): ClassReportPath => `${classReportStudentPath(classId, month, studentId)}/photos`;
export const classReportPhotoPath = (classId: string, month: string, studentId: string, photoId: string): ClassReportPath => `${classReportPhotosPath(classId, month, studentId)}/${encodeURIComponent(photoId)}`;
export const classReportMainPhotoPath = (classId: string, month: string, studentId: string, photoId: string): ClassReportPath => `${classReportPhotoPath(classId, month, studentId, photoId)}/main`;
export const classReportDeliveryPath = (classId: string, month: string): ClassReportPath => `${reportPath(classId, month)}/delivery`;
export const classReportResendPath = (classId: string, month: string): ClassReportPath => `${reportPath(classId, month)}/notices/resend`;
export const classReportPublicationsPath = (classId: string, month: string, studentId: string): ClassReportPath => `${classReportStudentPath(classId, month, studentId)}/publications`;
export type ClassReportProgressPath = `${ApiPath.CLASSES}/${string}/report-progress${string}`;
export const classReportProgressPath = (classId: string, month?: string): ClassReportProgressPath =>
  `${ApiPath.CLASSES}/${encodeURIComponent(classId)}/report-progress${month ? `?${new URLSearchParams({ month })}` : ""}`;

const reportPath = (classId: string, month: string): ClassReportPath => `${ApiPath.CLASSES}/${encodeURIComponent(classId)}/monthly-reports/${encodeURIComponent(month)}`;
export const classReportPath = reportPath;
export const classReportSubjectPath = (classId: string, month: string, subjectId: string): ClassReportPath => `${reportPath(classId, month)}/subjects/${encodeURIComponent(subjectId)}`;
export const classReportOverviewPath = (classId: string, month: string): ClassReportPath => `${reportPath(classId, month)}/overview`;
export const classReportStudentPath = (classId: string, month: string, studentId: string): ClassReportPath => `${reportPath(classId, month)}/students/${encodeURIComponent(studentId)}`;
export const classReportStudentSubjectPath = (classId: string, month: string, studentId: string, subjectId: string): ClassReportPath =>
  `${classReportStudentPath(classId, month, studentId)}/subjects/${encodeURIComponent(subjectId)}`;

// The query of the student list of a class.
export enum RosterQuery {
  SEARCH = "search",
  GENDER = "gender",
  STATUS = "status",
  SORT = "sort",
  ORDER = "order",
  PAGE = "page",
  SIZE = "size",
}

const rosterQuery = (params: Partial<Record<RosterQuery, string>>) => new URLSearchParams(Object.entries(params).filter(([, value]) => value !== undefined && value !== ""));

export const classRosterPath = (classId: string, params: Partial<Record<RosterQuery, string>> = {}): ClassRosterPath => `${ApiPath.CLASSES}/${encodeURIComponent(classId)}/roster?${rosterQuery(params)}`;
export const classAttentionPath = (classId: string): ClassAttentionPath => `${ApiPath.CLASSES}/${encodeURIComponent(classId)}/attention`;
export const classTeachersPath = (classId: string): ClassTeachersPath => `${ApiPath.CLASSES}/${encodeURIComponent(classId)}/teachers`;
export const classSubjectsPath = (classId: string): ClassSubjectsPath => `${ApiPath.CLASSES}/${encodeURIComponent(classId)}/subjects`;

// MTSS: the interventions of a class, the goals and strategies to choose from, and the focus areas.
export type MtssPath =
  | "/api/mtss/interventions"
  | `/api/mtss/interventions?${string}`
  | `/api/mtss/interventions/options?${string}`
  | `/api/mtss/goal-templates?${string}`
  | `/api/mtss/strategies?${string}`
  | `/api/mtss/interventions/${string}`
  | `/api/mtss/check-ins/${string}`
  | `/api/mtss/people?${string}`
  | `/api/mtss/goal-templates/${string}`
  | `/api/mtss/focus-areas?${string}`
  | "/api/mtss/strategies"
  | `/api/mtss/strategies/${string}`
  | "/api/mtss/goal-templates"
  | `/api/mtss/focus-areas/${string}`
  | "/api/mtss/focus-areas";

export enum MtssQuery {
  CLASS_ID = "class_id",
  FOCUS_AREA_ID = "focus_area_id",
  TIER = "tier",
  STATUS = "status",
  INCLUDE_UNIVERSAL = "include_universal",
  IS_ACTIVE = "is_active",
  ROLE = "role",
  SEARCH = "search",
  PAGE = "page",
  SIZE = "size",
}

const mtssQuery = (params: Partial<Record<MtssQuery, string>>) => new URLSearchParams(Object.entries(params).filter(([, value]) => value !== undefined && value !== ""));

export const MTSS_INTERVENTIONS_PATH: MtssPath = "/api/mtss/interventions";
export const MTSS_FOCUS_AREAS_PATH: MtssPath = "/api/mtss/focus-areas";
export const mtssInterventionPath = (id: string): MtssPath => `/api/mtss/interventions/${encodeURIComponent(id)}`;
export const mtssCheckInsPath = (interventionId: string): MtssPath => `/api/mtss/interventions/${encodeURIComponent(interventionId)}/check-ins`;
// Whom the people list offers: those who may lead, so own an intervention.
export enum MtssPeopleRole {
  LEAD = "LEAD",
}

export enum MtssInterventionAction {
  PAUSE = "pause",
  RESUME = "resume",
  END = "end",
  OWNER = "owner",
}

export const mtssInterventionActionPath = (id: string, action: MtssInterventionAction): MtssPath => `/api/mtss/interventions/${encodeURIComponent(id)}/${action}`;
export const mtssFocusAreasCatalogPath = (params: Partial<Record<MtssQuery, string>> = {}): MtssPath => `/api/mtss/focus-areas?${mtssQuery(params)}`;
export const mtssFocusAreaPath = (id: string): MtssPath => `/api/mtss/focus-areas/${encodeURIComponent(id)}`;
export const mtssFocusAreaActivePath = (id: string): MtssPath => `/api/mtss/focus-areas/${encodeURIComponent(id)}/active`;
export const MTSS_FOCUS_AREA_OPTIONS_PATH: MtssPath = "/api/mtss/focus-areas/options";
export const MTSS_GOAL_TEMPLATES_PATH: MtssPath = "/api/mtss/goal-templates";
export const mtssGoalTemplateActivePath = (id: string): MtssPath => `/api/mtss/goal-templates/${encodeURIComponent(id)}/active`;
export const MTSS_STRATEGIES_PATH: MtssPath = "/api/mtss/strategies";
export const mtssStrategyPath = (id: string): MtssPath => `/api/mtss/strategies/${encodeURIComponent(id)}`;
export const mtssStrategyActivePath = (id: string): MtssPath => `/api/mtss/strategies/${encodeURIComponent(id)}/active`;
export const mtssGoalTemplatePath = (id: string): MtssPath => `/api/mtss/goal-templates/${encodeURIComponent(id)}`;
export const mtssPeoplePath = (params: Partial<Record<MtssQuery, string>> = {}): MtssPath => `/api/mtss/people?${mtssQuery(params)}`;
export const mtssCheckInPath = (id: string): MtssPath => `/api/mtss/check-ins/${encodeURIComponent(id)}`;
export const mtssInterventionsPath = (params: Partial<Record<MtssQuery, string>> = {}): MtssPath => `/api/mtss/interventions?${mtssQuery(params)}`;
export const mtssInterventionOptionsPath = (classId: string): MtssPath => `/api/mtss/interventions/options?${mtssQuery({ [MtssQuery.CLASS_ID]: classId })}`;
export const mtssGoalTemplatesPath = (params: Partial<Record<MtssQuery, string>> = {}): MtssPath => `/api/mtss/goal-templates?${mtssQuery(params)}`;
export const mtssStrategiesPath = (params: Partial<Record<MtssQuery, string>> = {}): MtssPath => `/api/mtss/strategies?${mtssQuery(params)}`;
