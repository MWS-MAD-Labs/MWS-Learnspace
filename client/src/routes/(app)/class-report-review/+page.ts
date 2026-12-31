import { redirect } from "@sveltejs/kit";
import { Route } from "#lib/constants/routes.ts";

// The reviews of the class reports are in the tracker of Reports now.
export const load = () => redirect(307, Route.REPORTS);
