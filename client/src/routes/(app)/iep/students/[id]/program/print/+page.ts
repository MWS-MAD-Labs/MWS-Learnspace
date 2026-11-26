import { redirect } from "@sveltejs/kit";
import { iepProgramViewRoute } from "#lib/constants/routes.ts";

// The sheet of the IEP is on the page of view now; the old address, kept in links, goes there with the semester it named.
export function load({ params, url }: { params: { id: string }; url: URL }) {
  redirect(307, `${iepProgramViewRoute(params.id)}${url.search}`);
}
