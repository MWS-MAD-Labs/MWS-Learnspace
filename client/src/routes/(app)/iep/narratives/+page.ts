import { redirect } from "@sveltejs/kit";
import { Route } from "#lib/constants/routes.ts";

// The page moved into Narrative Texts.
export const load = () => redirect(307, Route.NARRATIVE_TEXTS_IEP);
