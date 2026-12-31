import { redirect } from "@sveltejs/kit";
import { Route } from "#lib/constants/routes.ts";

// The tracker of the reports has a menu of its own now.
export const load = ({ url }: { url: URL }) => redirect(307, `${Route.REPORTS}${url.search}`);
