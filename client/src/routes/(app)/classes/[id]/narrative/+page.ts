import { redirect } from "@sveltejs/kit";
import { classNarrativeRoute } from "#lib/constants/routes.ts";

// The narrative is written in the tab of its report now: an old address opens the Narrative look there.
export function load({ params, url }: { params: { id: string }; url: URL }) {
  const read = (name: string) => url.searchParams.get(name) ?? undefined;
  redirect(307, classNarrativeRoute(params.id, { kind: read("kind"), month: read("month"), semester: read("semester"), section: read("section") }));
}
