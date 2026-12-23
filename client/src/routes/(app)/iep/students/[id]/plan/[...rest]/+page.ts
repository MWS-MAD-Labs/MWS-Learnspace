import { redirect } from "@sveltejs/kit";
import { iepPlanIepRoute } from "#lib/constants/routes.ts";

// The goals are written in the Plan IEP: the plan of old and the page where its goals were written lead there.
export function load({ params }: { params: { id: string } }) {
  redirect(307, iepPlanIepRoute(params.id));
}
