import { redirect } from "@sveltejs/kit";

// The page moved into Narrative Texts.
export const load = () => redirect(307, "/narrative-texts/report");
