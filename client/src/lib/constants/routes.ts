import { PERIOD_KIND_CONFIG, PeriodKind, ReportView } from "#lib/constants/class-report.ts";
import { appPath } from "#lib/utils/app-path.ts";

export const Route = {
  HOME: appPath("/"),
  AUTH_SSO: appPath("/auth/sso"),
  CLASSES: appPath("/classes"),
  REPORTS: appPath("/reports"),
  REPORTS_IEP: appPath("/reports/iep"),
  AUDIT: appPath("/audit"),
  ATTENDANCE_REQUESTS: appPath("/attendance-requests"),
  ATTENDANCE_REQUESTS_REVIEW: appPath("/attendance-requests/review"),
  HOLIDAYS: appPath("/holidays"),
  OBSERVATIONS: appPath("/observations"),
  OBSERVATION_INSTRUMENTS: appPath("/observations/instruments"),
  OBSERVATION_AUDIT: appPath("/observation-audit"),
  IEP: appPath("/iep"),
  NARRATIVE_TEXTS: appPath("/narrative-texts"),
  NARRATIVE_TEXTS_IEP: appPath("/narrative-texts/iep"),
  IEP_CATALOG: appPath("/iep/catalog"),
  IEP_REPORTS: appPath("/iep/reports"),
  DIRECTORY: appPath("/directory"),
  DIRECTORY_TEACHERS: appPath("/directory/teachers"),
  SCHOOL_HOURS: appPath("/school-hours"),
  FAMILY_PORTAL: appPath("/family-portal"),
  SCHOOL_WEEKS: appPath("/school-weeks"),
  MTSS_CATALOG: appPath("/mtss-catalog"),
  REPORT_SUBJECTS: appPath("/report-subjects"),
  CLASS_REPORT_REVIEW: appPath("/class-report-review"),
} as const;
export type Route = (typeof Route)[keyof typeof Route];


export const observationRoute = (assignmentId: string) => `${Route.OBSERVATIONS}/${encodeURIComponent(assignmentId)}`;

export const iepStudentReportsRoute = (studentId: string) => `${Route.IEP}/students/${encodeURIComponent(studentId)}/reports`;
export const iepReportRoute = (studentId: string, reportId: string) => `${iepStudentReportsRoute(studentId)}/${encodeURIComponent(reportId)}`;
// Where a report is looked at: the sheet as the guardians read it.
export const iepReportViewRoute = (studentId: string, reportId: string) => `${iepReportRoute(studentId, reportId)}/view`;
// The tab where the narrative of a report is written and reviewed, on the report when it is told.
// The tabs of the program page (all the students of the SE teacher together) and the narrative of one report.
export const iepNarrativeListRoute = (kind?: string) => `${Route.IEP}/narrative${kind ? `?kind=${encodeURIComponent(kind)}` : ""}`;
export const iepNarrativeRoute = (reportId: string) => `${Route.IEP}/narrative/${encodeURIComponent(reportId)}`;
export const IEP_STUDENTS_TAB = `${Route.IEP}/students`;
export const IEP_PLAN_TAB = `${Route.IEP}/plan`;
// The plan of the semester of one student, as the school writes its IEP document.
export const IEP_PLAN_IEP_TAB = `${Route.IEP}/plan-iep`;
// The list of the reports of a kind, for all the students.
// The IEP tab of Reports, on a month and a kind of document (IepReportTrackerParam).
export const iepReportTrackerRoute = (search: Record<string, string>) => `${Route.REPORTS_IEP}?${new URLSearchParams(search)}`;
export const iepReportsListRoute = (kind: string) => `${Route.IEP_REPORTS}?kind=${encodeURIComponent(kind)}`;
export const IEP_WEEKLY_TAB = `${Route.IEP}/weekly`;
export const IEP_MONTHLY_TAB = `${Route.IEP}/monthly`;
export const IEP_MID_SEMESTER_TAB = `${Route.IEP}/mid-semester`;
export const IEP_SEMESTER_TAB = `${Route.IEP}/semester`;
// A student under each tab of the IEP: /iep/weekly/{id}, /iep/plan/{id} and the rest. The pages are the ones under /iep/students/{id}; `reroute` (hooks.ts) maps one to the other.
export const iepProgramRoute = (studentId: string) => `${IEP_SEMESTER_TAB}/${encodeURIComponent(studentId)}`;
export const iepMidSemesterRoute = (studentId: string) => `${IEP_MID_SEMESTER_TAB}/${encodeURIComponent(studentId)}`;
export const iepPlanIepRoute = (studentId: string, programId?: string) => `${IEP_PLAN_IEP_TAB}/${encodeURIComponent(studentId)}${programId ? `?program=${encodeURIComponent(programId)}` : ""}`;
export const iepProgramViewRoute = (studentId: string) => `${iepPlanIepRoute(studentId)}/view`;
export const iepWeeklyRoute = (studentId: string) => `${IEP_WEEKLY_TAB}/${encodeURIComponent(studentId)}`;
export const iepWeeklyWeekRoute = (studentId: string, week: string) => `${iepWeeklyRoute(studentId)}?week=${encodeURIComponent(week)}`;
export const iepMonthlyRoute = (studentId: string) => `${IEP_MONTHLY_TAB}/${encodeURIComponent(studentId)}`;
export const iepMonthRoute = (studentId: string, month: string) => `${iepMonthlyRoute(studentId)}/${encodeURIComponent(month)}`;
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

export const classAttendanceViewRoute = (classId: string, view: string) => `${classRoute(classId)}/${ClassTab.ATTENDANCE}?${new URLSearchParams({ view })}`;

export const classTeachersRoute = (classId: string) => `${classRoute(classId)}/${ClassTab.TEACHERS}`;
export const classSubjectsRoute = (classId: string) => `${classRoute(classId)}/${ClassTab.SUBJECTS}`;

export const classInterventionsRoute = (classId: string) => `${classRoute(classId)}/${ClassTab.INTERVENTIONS}`;

// The form that starts an intervention, with a student chosen when it is opened from the student.
export const classInterventionNewRoute = (classId: string, studentId?: string) =>
  `${classInterventionsRoute(classId)}/new${studentId ? `?${new URLSearchParams({ student: studentId })}` : ""}`;

// One intervention of the class: its facts, its progress and its check-ins.
export const classInterventionRoute = (classId: string, interventionId: string) => `${classInterventionsRoute(classId)}/${encodeURIComponent(interventionId)}`;

export const MTSS_CATALOG_GOALS_ROUTE = `${Route.MTSS_CATALOG}/goals`;
export const REPORT_REVIEW_PHASES_ROUTE = `${Route.REPORT_SUBJECTS}/review-phases`;
export const REPORT_LEVELS_ROUTE = `${Route.REPORT_SUBJECTS}/levels`;
export const MTSS_CATALOG_STRATEGIES_ROUTE = `${Route.MTSS_CATALOG}/strategies`;

// The Overview of a class: how its monthly reports stand. The month is for the distribution and the students it looks at.
export const classOverviewRoute = (classId: string, month?: string) => `${classRoute(classId)}/${ClassTab.OVERVIEW}${month ? `?${new URLSearchParams({ month })}` : ""}`;

// The monthly report of a class: the month with its students and subjects.
export const classMonthlyReportRoute = (classId: string, month?: string) => `${classRoute(classId)}/${ClassTab.MONTHLY_REPORT}${month ? `?${new URLSearchParams({ month })}` : ""}`;

// The narrative of a class for a month: written before the reports, checked by the editor, then put into every report.
export type NarrativeView = { kind?: string; month?: string; semester?: string; section?: string; photo_student?: string };
// It is written in the tab of its report, in the Narrative look.
const NARRATIVE_TAB: Record<string, ClassTab> = { MONTHLY: ClassTab.MONTHLY_REPORT, MID_SEMESTER: ClassTab.MID_SEMESTER, SEMESTER: ClassTab.SEMESTER };
export const classNarrativeRoute = (classId: string, view: NarrativeView = {}) => {
  const { kind, ...rest } = view;
  const query = new URLSearchParams(Object.entries({ ...rest, view: ReportView.NARRATIVE }).filter((entry): entry is [string, string] => entry[1] !== undefined && entry[1] !== ""));
  return `${classRoute(classId)}/${NARRATIVE_TAB[kind ?? "MONTHLY"] ?? ClassTab.MONTHLY_REPORT}?${query}`;
};

// The same address in the other look of its tab; a section belongs to the Narrative look only.
export const withReportView = (href: string, view: ReportView) => {
  const [path, search = ""] = href.split("?");
  const query = new URLSearchParams(search);
  query.set("view", view);
  if (view === ReportView.REPORT) query.delete("section");
  return `${path}?${query}`;
};

// The narrative of a class as a reviewer reads it, opened from the tracker of every class: the month or the semester, and the section open.
export const classNarrativeReaderRoute = (classId: string, view: NarrativeView = {}) => {
  const query = new URLSearchParams(Object.entries(view).filter((entry): entry is [string, string] => entry[1] !== undefined && entry[1] !== ""));
  return `${Route.REPORTS}/${encodeURIComponent(classId)}${query.size > 0 ? `?${query}` : ""}`;
};

// The Mid Semester report of a class, for a semester, and one student of it.
export const classMidReportRoute = (classId: string, semesterId?: string, kind: PeriodKind = PeriodKind.MID_SEMESTER) => `${classRoute(classId)}/${PERIOD_KIND_CONFIG[kind].routeSegment}${semesterId ? `?${new URLSearchParams({ semester: semesterId })}` : ""}`;
export const classMidReportStudentRoute = (classId: string, studentId: string, semesterId: string, kind: PeriodKind = PeriodKind.MID_SEMESTER, section?: string) =>
  `${classRoute(classId)}/${PERIOD_KIND_CONFIG[kind].routeSegment}/students/${encodeURIComponent(studentId)}?${new URLSearchParams({ semester: semesterId, ...(section ? { section } : {}) })}`;

// The same report as the family sees it, for the staff to look at before and after it is shared.
export const classMidReportGuardianRoute = (classId: string, studentId: string, semesterId: string, kind: PeriodKind = PeriodKind.MID_SEMESTER) =>
  `${classRoute(classId)}/${PERIOD_KIND_CONFIG[kind].routeSegment}/students/${encodeURIComponent(studentId)}/guardian-view?${new URLSearchParams({ semester: semesterId })}`;
export const classMonthlyReportGuardianRoute = (classId: string, studentId: string, month: string) =>
  `${classMonthlyReportRoute(classId)}/students/${encodeURIComponent(studentId)}/guardian-view?${new URLSearchParams({ month })}`;

// One student of the monthly report of a class: the document of the month.
export const classMonthlyReportStudentRoute = (classId: string, studentId: string, month: string, section?: string) =>
  `${classMonthlyReportRoute(classId)}/students/${encodeURIComponent(studentId)}?${new URLSearchParams({ month, ...(section ? { section } : {}) })}`;


export const GuardianRoute = {
  HOME: appPath("/guardian"),
  SIGN_IN: appPath("/guardian/sign-in"),
} as const;

export const guardianMidReportRoute = (id: string, kind: PeriodKind = PeriodKind.MID_SEMESTER) => `${GuardianRoute.HOME}/${PERIOD_KIND_CONFIG[kind].routeSegment}/${encodeURIComponent(id)}`;
export const guardianMonthlyReportRoute = (id: string) => `${GuardianRoute.HOME}/monthly/${encodeURIComponent(id)}`;
export const guardianReportRoute = (id: string) => `${GuardianRoute.HOME}/reports/${encodeURIComponent(id)}`;
export const guardianReportPrintRoute = (id: string) => `${guardianReportRoute(id)}/print`;
