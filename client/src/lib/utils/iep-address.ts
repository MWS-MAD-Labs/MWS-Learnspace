import { IEP_MID_SEMESTER_TAB, IEP_MONTHLY_TAB, IEP_PLAN_TAB, IEP_SEMESTER_TAB, IEP_WEEKLY_TAB, Route } from "#lib/constants/routes.ts";

const TAB_OF_PAGE: Record<string, string> = { weekly: IEP_WEEKLY_TAB, plan: IEP_PLAN_TAB, monthly: IEP_MONTHLY_TAB, "mid-semester": IEP_MID_SEMESTER_TAB, program: IEP_SEMESTER_TAB };

// The address of a page of a student under its tab, for an old address under /iep/students/{id}; null when the page has no tab of its own
// (the overview of the student, its reports) or the address is already the one under the tab.
export function prettyAddress(pathname: string): string | null {
  const [, root, students, id, page, ...rest] = pathname.split("/");
  if (`/${root}` !== Route.IEP || students !== "students" || !id || !page) return null;
  if (page === "evidence") return `${IEP_WEEKLY_TAB}/${id}/evidence${rest.length ? `/${rest.join("/")}` : ""}`;
  const tab = TAB_OF_PAGE[page];
  return tab ? `${tab}/${id}${rest.length ? `/${rest.join("/")}` : ""}` : null;
}
