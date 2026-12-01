import { PERIOD_KIND_CONFIG, PeriodKind } from "#lib/constants/class-report.ts";
import { IEP_VIEW_PARAM, IepViewMode } from "./iep.ts";

export enum Route {
  HOME = "/",
  AUTH_SSO = "/auth/sso",
  CLASSES = "/classes",
  AUDIT = "/audit",
  ATTENDANCE_REQUESTS = "/attendance-requests",
  ATTENDANCE_REQUESTS_REVIEW = "/attendance-requests/review",
  HOLIDAYS = "/holidays",
  OBSERVATIONS = "/observations",
  OBSERVATION_INSTRUMENTS = "/observations/instruments",
  OBSERVATION_AUDIT = "/observation-audit",
  IEP = "/iep",
  IEP_CATALOG = "/iep/catalog",
  IEP_NARRATIVES = "/iep/narratives",
  IEP_REPORTS = "/iep/reports",
  DIRECTORY = "/directory",
  DIRECTORY_TEACHERS = "/directory/teachers",
  SCHOOL_HOURS = "/school-hours",
  FAMILY_PORTAL = "/family-portal",
  SCHOOL_WEEKS = "/school-weeks",
  MTSS_CATALOG = "/mtss-catalog",
  REPORT_SUBJECTS = "/report-subjects",
  CLASS_REPORT_REVIEW = "/class-report-review",
  CLASS_REPORT_TEXTS = "/class-report-texts",
}


export const observationRoute = (assignmentId: string) => `${Route.OBSERVATIONS}/${encodeURIComponent(assignmentId)}`;

export const iepStudentReportsRoute = (studentId: string) => `${Route.IEP}/students/${encodeURIComponent(studentId)}/reports`;
export const iepReportRoute = (studentId: string, reportId: string) => `${iepStudentReportsRoute(studentId)}/${encodeURIComponent(reportId)}`;
// Where a report is looked at, as the sheet (the default) or as the guardians read it.
export const iepReportViewRoute = (studentId: string, reportId: string, mode: IepViewMode = IepViewMode.PDF) =>
  `${iepReportRoute(studentId, reportId)}/view${mode === IepViewMode.GUARDIAN ? `?${IEP_VIEW_PARAM}=${IepViewMode.GUARDIAN}` : ""}`;
export const iepEvidenceRoute = (studentId: string) => `${Route.IEP}/students/${encodeURIComponent(studentId)}/evidence`;
export const iepProgramRoute = (studentId: string) => `${Route.IEP}/students/${encodeURIComponent(studentId)}/program`;
export const iepMidSemesterRoute = (studentId: string) => `${iepStudentRoute(studentId)}/mid-semester`;
export const iepProgramViewRoute = (studentId: string) => `${iepProgramRoute(studentId)}/view`;
export const iepWeeklyRoute = (studentId: string) => `${iepStudentRoute(studentId)}/weekly`;
export const iepMonthlyRoute = (studentId: string) => `${iepStudentRoute(studentId)}/monthly`;
export const iepMonthRoute = (studentId: string, month: string) => `${iepMonthlyRoute(studentId)}/${encodeURIComponent(month)}`;
export const iepReviewRoute = (studentId: string) => `${Route.IEP}/review/${encodeURIComponent(studentId)}`;
export const iepStudentRoute = (studentId: string) => `${Route.IEP}/students/${encodeURIComponent(studentId)}`;
export const studentObservationsRoute = (studentId: string) => `${Route.OBSERVATIONS}/students/${encodeURIComponent(studentId)}`;

export const classRoute = (classId: string) => `${Route.CLASSES}/${encodeURIComponent(classId)}`;

export enum ClassTab {
  OVERVIEW = "overview",
  TEACHERS = "teachers",
  SUBJECTS = "subjects",
  INTERVENTIONS = "interventions",
  ATTENDANCE = "attendance",
  MONTHLY_REPORT = "monthly-report",
  MID_SEMESTER = "mid-semester",
  SEMESTER = "semester",
}

export const classAttendanceRoute = (classId: string, date?: string) =>
  `${classRoute(classId)}/${ClassTab.ATTENDANCE}${date ? `?${new URLSearchParams({ date })}` : ""}`;

export const classTeachersRoute = (classId: string) => `${classRoute(classId)}/${ClassTab.TEACHERS}`;
export const classSubjectsRoute = (classId: string) => `${classRoute(classId)}/${ClassTab.SUBJECTS}`;

export const classInterventionsRoute = (classId: string) => `${classRoute(classId)}/${ClassTab.INTERVENTIONS}`;

// The form that starts an intervention, with a student chosen when it is opened from the student.
export const classInterventionNewRoute = (classId: string, studentId?: string) =>
  `${classInterventionsRoute(classId)}/new${studentId ? `?${new URLSearchParams({ student: studentId })}` : ""}`;

// One intervention of the class: its facts, its progress and its check-ins.
export const classInterventionRoute = (classId: string, interventionId: string) => `${classInterventionsRoute(classId)}/${encodeURIComponent(interventionId)}`;

export const MTSS_CATALOG_GOALS_ROUTE = `${Route.MTSS_CATALOG}/goals`;
export const MTSS_CATALOG_STRATEGIES_ROUTE = `${Route.MTSS_CATALOG}/strategies`;

// The Overview of a class: how its monthly reports stand. The month is for the distribution and the students it looks at.
export const classOverviewRoute = (classId: string, month?: string) => `${classRoute(classId)}/${ClassTab.OVERVIEW}${month ? `?${new URLSearchParams({ month })}` : ""}`;

// The monthly report of a class: the month with its students and subjects.
export const classMonthlyReportRoute = (classId: string, month?: string) => `${classRoute(classId)}/${ClassTab.MONTHLY_REPORT}${month ? `?${new URLSearchParams({ month })}` : ""}`;

// The Mid Semester report of a class, for a semester, and one student of it.
export const classMidReportRoute = (classId: string, semesterId?: string, kind: PeriodKind = PeriodKind.MID_SEMESTER) => `${classRoute(classId)}/${PERIOD_KIND_CONFIG[kind].routeSegment}${semesterId ? `?${new URLSearchParams({ semester: semesterId })}` : ""}`;
export const classMidReportStudentRoute = (classId: string, studentId: string, semesterId: string, kind: PeriodKind = PeriodKind.MID_SEMESTER) =>
  `${classRoute(classId)}/${PERIOD_KIND_CONFIG[kind].routeSegment}/students/${encodeURIComponent(studentId)}?${new URLSearchParams({ semester: semesterId })}`;

// The report of one student as the PDF it will be, shown before it is kept.
export const classMidReportSheetRoute = (classId: string, studentId: string, semesterId: string, kind: PeriodKind = PeriodKind.MID_SEMESTER) =>
  `${classRoute(classId)}/${PERIOD_KIND_CONFIG[kind].routeSegment}/students/${encodeURIComponent(studentId)}/sheet?${new URLSearchParams({ semester: semesterId })}`;

// The same report as the family sees it, for the staff to look at before and after it is shared.
export const classMidReportGuardianRoute = (classId: string, studentId: string, semesterId: string, kind: PeriodKind = PeriodKind.MID_SEMESTER) =>
  `${classRoute(classId)}/${PERIOD_KIND_CONFIG[kind].routeSegment}/students/${encodeURIComponent(studentId)}/guardian-view?${new URLSearchParams({ semester: semesterId })}`;
export const classMonthlyReportGuardianRoute = (classId: string, studentId: string, month: string) =>
  `${classMonthlyReportRoute(classId)}/students/${encodeURIComponent(studentId)}/guardian-view?${new URLSearchParams({ month })}`;

// One student of the monthly report of a class: the document of the month.
export const classMonthlyReportStudentRoute = (classId: string, studentId: string, month: string) =>
  `${classMonthlyReportRoute(classId)}/students/${encodeURIComponent(studentId)}?${new URLSearchParams({ month })}`;

// The sheet of one student for the month, laid out for A4 to print.
export const classMonthlyReportSheetRoute = (classId: string, studentId: string, month: string) =>
  `${classMonthlyReportRoute(classId)}/students/${encodeURIComponent(studentId)}/sheet?${new URLSearchParams({ month })}`;


export enum GuardianRoute {
  HOME = "/guardian",
  SIGN_IN = "/guardian/sign-in",
}

export const guardianMidReportRoute = (id: string, kind: PeriodKind = PeriodKind.MID_SEMESTER) => `${GuardianRoute.HOME}/${PERIOD_KIND_CONFIG[kind].routeSegment}/${encodeURIComponent(id)}`;
export const guardianMonthlyReportRoute = (id: string) => `${GuardianRoute.HOME}/monthly/${encodeURIComponent(id)}`;
export const guardianReportRoute = (id: string) => `${GuardianRoute.HOME}/reports/${encodeURIComponent(id)}`;
export const guardianReportPrintRoute = (id: string) => `${guardianReportRoute(id)}/print`;
