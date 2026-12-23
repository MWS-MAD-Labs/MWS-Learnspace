import { redirect } from "@sveltejs/kit";
import { IepReportType } from "#lib/constants/iep.ts";
import { oldListTarget } from "#lib/utils/iep-period-reports.ts";

// The list moved into the Reports tab.
export const load = ({ url }: { url: URL }) => redirect(307, oldListTarget(IepReportType.MID_SEMESTER, url.searchParams));
