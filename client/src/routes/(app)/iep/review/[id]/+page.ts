import { redirect } from "@sveltejs/kit";
import { iepPlanIepRoute } from "#lib/constants/routes.ts";

// The page where a plan was marked ready is gone: approving the Plan IEP does that.
export const load = ({ params }: { params: { id: string } }) => redirect(307, iepPlanIepRoute(params.id));
