import { redirect } from "@sveltejs/kit";
import { classOverviewRoute } from "#lib/constants/routes.ts";

// The recap of the attendance is a part of the Overview of the class.
export function load({ params }: { params: { id: string } }) {
  redirect(307, classOverviewRoute(params.id));
}
