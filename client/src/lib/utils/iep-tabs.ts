import { IepProgramTabLabel } from "#lib/constants/copy.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { IEP_MID_SEMESTER_TAB, IEP_PLAN_TAB, IEP_STUDENTS_TAB, IEP_MONTHLY_TAB, IEP_SEMESTER_TAB, IEP_WEEKLY_TAB, Route, iepNarrativeListRoute } from "#lib/constants/routes.ts";

// The tabs of the IEP page: for whoever may read the IEP, the overview of the students, the narrative, and the list of each kind of report.
export function visibleIepTabs(permissions: readonly string[]) {
  if (!permissions.includes(Permission.IEP_READ)) return [];
  return [
    { label: IepProgramTabLabel.OVERVIEW, href: Route.IEP },
    { label: IepProgramTabLabel.STUDENTS, href: IEP_STUDENTS_TAB },
    // The plan of the week is written by the SE teacher and decided on by the coordinator.
    ...(permissions.includes(Permission.IEP_WRITE) || permissions.includes(Permission.IEP_MANAGE) ? [{ label: IepProgramTabLabel.PLAN, href: IEP_PLAN_TAB }] : []),
    { label: IepProgramTabLabel.NARRATIVE, href: iepNarrativeListRoute() },
    { label: IepProgramTabLabel.WEEKLY, href: IEP_WEEKLY_TAB },
    { label: IepProgramTabLabel.MONTHLY, href: IEP_MONTHLY_TAB },
    { label: IepProgramTabLabel.MID_SEMESTER, href: IEP_MID_SEMESTER_TAB },
    { label: IepProgramTabLabel.SEMESTER, href: IEP_SEMESTER_TAB },
  ];
}

// The Narrative Texts are written by the people who write the IEP only.
export const canOpenNarrativeTexts = (permissions: readonly string[]) => permissions.includes(Permission.IEP_WRITE);

// The Plan tab and its pages of the week are for the people who write the plan and the coordinator who decides on it.
export const canOpenPlan = (permissions: readonly string[]) => visibleIepTabs(permissions).some((tab) => tab.label === IepProgramTabLabel.PLAN);
