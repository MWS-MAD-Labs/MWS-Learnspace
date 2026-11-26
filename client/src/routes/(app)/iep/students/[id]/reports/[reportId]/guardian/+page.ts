import { redirect } from "@sveltejs/kit";
import { IepViewMode } from "#lib/constants/iep.ts";
import { iepReportViewRoute } from "#lib/constants/routes.ts";

// The look at what the guardians read is a mode of the page of view now; the old address, kept in links, goes there.
export function load({ params }: { params: { id: string; reportId: string } }) {
  redirect(307, iepReportViewRoute(params.id, params.reportId, IepViewMode.GUARDIAN));
}
