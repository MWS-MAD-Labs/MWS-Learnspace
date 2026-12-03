import { redirect } from "@sveltejs/kit";

// The only texts kept here are those of the IEP.
export const load = () => redirect(307, "/narrative-texts/iep");
