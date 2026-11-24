import { redirect } from "@sveltejs/kit";
import { iepMonthlyRoute } from "#lib/constants/routes.ts";

// The reports are read by month: the list of reports is the months of the school year.
export function load({ params }: { params: { id: string } }) {
  redirect(307, iepMonthlyRoute(params.id));
}
