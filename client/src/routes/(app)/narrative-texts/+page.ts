import { redirect } from "@sveltejs/kit";
import { Route } from "#lib/constants/routes.ts";

// The only texts kept here are those of the IEP.
export const load = () => redirect(307, Route.NARRATIVE_TEXTS_IEP);
