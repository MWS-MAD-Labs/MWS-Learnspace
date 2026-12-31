import { redirect } from "@sveltejs/kit";
import { Route } from "#lib/constants/routes.ts";

// The reading page of a narrative is under Reports now.
export const load = ({ params, url }: { params: { id: string }; url: URL }) => redirect(307, `${Route.REPORTS}/${encodeURIComponent(params.id)}${url.search}`);
