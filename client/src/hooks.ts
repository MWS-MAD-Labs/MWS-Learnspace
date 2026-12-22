import { PUBLIC_APP_BASE_PATH } from "$app/env/public";

// A student is opened under the tab of the IEP it is read from: /iep/weekly/{id}, /iep/plan/{id}, /iep/monthly/{id}, /iep/mid-semester/{id},
// /iep/semester/{id} and /iep/plan-iep/{id}. The pages are the ones under /iep/students/{id}, so the address shown is one thing and the page that loads another.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PAGE_OF_TAB: Record<string, string> = { weekly: "weekly", plan: "plan", monthly: "monthly", "mid-semester": "mid-semester", semester: "program", "plan-iep": "plan-iep" };

export function iepPageOf(pathname: string): string | null {
  const [, root, tab, id, ...rest] = pathname.split("/");
  if (root !== "iep" || !tab || !id || !(tab in PAGE_OF_TAB) || !UUID.test(id)) return null;
  // The evidence of a week is a page of the weeks.
  const [first, ...others] = rest;
  const page = tab === "weekly" && first === "evidence" ? ["evidence", ...others] : [PAGE_OF_TAB[tab]!, ...rest];
  return `/iep/students/${id}/${page.join("/")}`;
}

export const reroute = ({ url }: { url: URL }): string | undefined => {
  const pathname = PUBLIC_APP_BASE_PATH && url.pathname.startsWith(`${PUBLIC_APP_BASE_PATH}/`)
    ? url.pathname.slice(PUBLIC_APP_BASE_PATH.length)
    : url.pathname;
  const page = iepPageOf(pathname);
  return page ? `${PUBLIC_APP_BASE_PATH}${page}` : undefined;
};
