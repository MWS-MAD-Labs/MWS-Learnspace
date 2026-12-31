import { ReportTrackerText } from "#lib/constants/class-report.ts";
import { IEP_REPORT_PERMISSIONS } from "#lib/constants/navigation.ts";
import { Route } from "#lib/constants/routes.ts";
import { canSeeReports } from "./report-tracker.ts";

// Which reports a person has a part in: those of the classes, and those of the IEP.
export const reportParts = (permissions: readonly string[]) => ({ classes: canSeeReports(permissions), iep: IEP_REPORT_PERMISSIONS.some((permission) => permissions.includes(permission)) });

export function visibleReportTabs(permissions: readonly string[]) {
  const parts = reportParts(permissions);
  return [...(parts.classes ? [{ label: ReportTrackerText.TAB_GENERAL, href: Route.REPORTS }] : []), ...(parts.iep ? [{ label: ReportTrackerText.TAB_IEP, href: Route.REPORTS_IEP }] : [])];
}

// Where the address of a tab the person does not have goes: to the one they have, or to the classes with neither. Null to stay.
export function reportsRedirect(permissions: readonly string[], pathname: string): Route | null {
  const tabs = visibleReportTabs(permissions);
  return tabs.some((tab) => tab.href === pathname) ? null : (tabs[0]?.href ?? Route.CLASSES);
}
