import { Permission } from "#lib/constants/permissions.ts";

export enum OverviewSection {
  ATTENTION = "attention",
  REPORTS = "reports",
  MONTHLY_REPORT = "monthly-report",
  ATTENDANCE = "attendance",
  INTERVENTIONS = "interventions",
}

// The parts of the Overview of a class that the person has a say in: who needs attention for whoever reads the reports or MTSS, the reports for whoever reads them, the attendance for everyone who sees the
// class, and the interventions for whoever reads MTSS.
export const overviewSections = (permissions: readonly string[]): OverviewSection[] => [
  ...(permissions.includes(Permission.REPORT_READ) || permissions.includes(Permission.MTSS_READ) ? [OverviewSection.ATTENTION] : []),
  ...(permissions.includes(Permission.REPORT_READ) ? [OverviewSection.REPORTS, OverviewSection.MONTHLY_REPORT] : []),
  OverviewSection.ATTENDANCE,
  ...(permissions.includes(Permission.MTSS_READ) ? [OverviewSection.INTERVENTIONS] : []),
];

// The cards of the Overview in two columns: the wide one for who needs attention and the levels, the narrow one for the reports, the attendance and the interventions.
const MAIN: readonly OverviewSection[] = [OverviewSection.ATTENTION, OverviewSection.MONTHLY_REPORT];

export const overviewColumns = (sections: readonly OverviewSection[]) => ({
  main: sections.filter((section) => MAIN.includes(section)),
  side: [OverviewSection.REPORTS, OverviewSection.ATTENDANCE, OverviewSection.INTERVENTIONS].filter((section) => sections.includes(section)),
});
