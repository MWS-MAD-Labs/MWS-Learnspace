import { IepProgramTabLabel } from "#lib/constants/copy.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { iepStudentTabs } from "./iep.ts";
import { IEP_STUDENTS_TAB, Route } from "#lib/constants/routes.ts";

// The tabs of the IEP page: for whoever may read the IEP, the overview, the students and the reports of every kind.
export function visibleIepTabs(permissions: readonly string[]) {
  if (!permissions.includes(Permission.IEP_READ)) return [];
  return [
    { label: IepProgramTabLabel.OVERVIEW, href: Route.IEP },
    { label: IepProgramTabLabel.STUDENTS, href: IEP_STUDENTS_TAB },
    { label: IepProgramTabLabel.REPORTS, href: Route.IEP_REPORTS },
  ];
}

// The tabs of one student: the plan, each stretch of the IEP and the progress. The plan belongs to one student, so it is here and not in the row of the
// whole IEP; whoever may read the IEP sees it, and a reader only reads it.
export const visibleStudentTabs = (permissions: readonly string[], studentId: string, planIepApproved = true) => (permissions.includes(Permission.IEP_READ) ? iepStudentTabs(studentId, planIepApproved) : []);

// The Narrative Texts are written by the people who write the IEP only.
export const canOpenNarrativeTexts = (permissions: readonly string[]) => permissions.includes(Permission.IEP_WRITE);

