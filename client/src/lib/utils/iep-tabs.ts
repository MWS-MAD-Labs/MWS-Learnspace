import { IepProgramTabLabel } from "#lib/constants/copy.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { iepStudentTabs } from "./iep.ts";
import { IEP_MID_SEMESTER_TAB, IEP_STUDENTS_TAB, IEP_MONTHLY_TAB, IEP_SEMESTER_TAB, IEP_WEEKLY_TAB, Route } from "#lib/constants/routes.ts";

// The tabs of the IEP page: for whoever may read the IEP, the overview of the students and the list of each kind of report.
export function visibleIepTabs(permissions: readonly string[]) {
  if (!permissions.includes(Permission.IEP_READ)) return [];
  return [
    { label: IepProgramTabLabel.OVERVIEW, href: Route.IEP },
    { label: IepProgramTabLabel.STUDENTS, href: IEP_STUDENTS_TAB },
    { label: IepProgramTabLabel.WEEKLY, href: IEP_WEEKLY_TAB },
    { label: IepProgramTabLabel.MONTHLY, href: IEP_MONTHLY_TAB },
    { label: IepProgramTabLabel.MID_SEMESTER, href: IEP_MID_SEMESTER_TAB },
    { label: IepProgramTabLabel.SEMESTER, href: IEP_SEMESTER_TAB },
  ];
}

// The tabs of one student: the overview, the plan and each stretch of the IEP. The plan belongs to one student, so it is here and not in the row of the
// whole IEP; whoever may read the IEP sees it, and a reader only reads it.
export const visibleStudentTabs = (permissions: readonly string[], studentId: string, planIepApproved = true) => (permissions.includes(Permission.IEP_READ) ? iepStudentTabs(studentId, planIepApproved) : []);

// The Narrative Texts are written by the people who write the IEP only.
export const canOpenNarrativeTexts = (permissions: readonly string[]) => permissions.includes(Permission.IEP_WRITE);

