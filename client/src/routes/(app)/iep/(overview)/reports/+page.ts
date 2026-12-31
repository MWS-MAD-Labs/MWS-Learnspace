import { redirect } from "@sveltejs/kit";
import { oldListTarget, parseKind } from "#lib/utils/iep-period-reports.ts";

// The reports of all the students moved to the IEP tab of Reports.
export const load = ({ url }: { url: URL }) => redirect(307, oldListTarget(parseKind(url.searchParams.get("kind")), url.searchParams));
