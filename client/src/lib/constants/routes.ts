export enum Route {
  HOME = "/",
  AUTH_SSO = "/auth/sso",
  CLASSES = "/classes",
  CLASSES_ANALYTICS = "/classes/analytics",
  AUDIT = "/audit",
  HOLIDAYS = "/holidays",
  OBSERVATIONS = "/observations",
  OBSERVATION_INSTRUMENTS = "/observations/instruments",
  OBSERVATION_AUDIT = "/observation-audit",
}

export const observationRoute = (assignmentId: string) => `${Route.OBSERVATIONS}/${encodeURIComponent(assignmentId)}`;

export const studentObservationsRoute = (studentId: string) => `${Route.OBSERVATIONS}/students/${encodeURIComponent(studentId)}`;

export const classRoute = (classId: string) => `${Route.CLASSES}/${encodeURIComponent(classId)}`;

export enum ClassTab {
  ATTENDANCE = "attendance",
  RECAP = "recap",
}

export const classAttendanceRoute = (classId: string, date?: string) =>
  `${classRoute(classId)}/${ClassTab.ATTENDANCE}${date ? `?${new URLSearchParams({ date })}` : ""}`;

export const classRecapRoute = (classId: string) => `${classRoute(classId)}/${ClassTab.RECAP}`;
