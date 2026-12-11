import { redirect } from "@sveltejs/kit";
import { classAttendanceViewRoute } from "#lib/constants/routes.ts";
import { AttendanceView } from "#lib/utils/class-tabs.ts";

// The recap of the attendance is a view of the Attendance tab of the class.
export function load({ params }: { params: { id: string } }) {
  redirect(307, classAttendanceViewRoute(params.id, AttendanceView.RECAP));
}
