import { redirect } from "@sveltejs/kit";

// The sheet and the look as the family reads it are one page now; the old address, kept in links, goes there with its query.
export function load({ params, url }: { params: { id: string; studentId: string }; url: URL }) {
  redirect(307, `/classes/${encodeURIComponent(params.id)}/monthly-report/students/${encodeURIComponent(params.studentId)}/guardian-view${url.search}`);
}
