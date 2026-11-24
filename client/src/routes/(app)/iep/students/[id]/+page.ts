import { redirect } from "@sveltejs/kit";
import { iepProgramRoute } from "#lib/constants/routes.ts";

// The IEP of a student opens on the IEP of the semester, the first of its three documents.
export function load({ params }: { params: { id: string } }) {
  redirect(307, iepProgramRoute(params.id));
}
