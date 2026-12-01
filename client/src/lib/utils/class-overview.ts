import { Permission } from "#lib/constants/permissions.ts";

export enum OverviewSection {
  MONTHLY_REPORT = "monthly-report",
  MID_SEMESTER = "mid-semester",
  SEMESTER = "semester",
  ATTENDANCE = "attendance",
  INTERVENTIONS = "interventions",
}

// The parts of the Overview of a class that the person has a say in: the reports for whoever reads them, the attendance for everyone who sees the
// class, and the interventions for whoever reads MTSS.
export const overviewSections = (permissions: readonly string[]): OverviewSection[] => [
  ...(permissions.includes(Permission.REPORT_READ) ? [OverviewSection.MONTHLY_REPORT, OverviewSection.MID_SEMESTER, OverviewSection.SEMESTER] : []),
  OverviewSection.ATTENDANCE,
  ...(permissions.includes(Permission.MTSS_READ) ? [OverviewSection.INTERVENTIONS] : []),
];
