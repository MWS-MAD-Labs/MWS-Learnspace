import { PortalDay, PORTAL_DAYS } from "#lib/constants/guardian-portal.ts";
import type { GuardianPortal } from "#lib/validation/guardian-portal.ts";

export const portalFixture = (over: Partial<GuardianPortal> = {}): GuardianPortal => ({
  is_open: true,
  open_time: "06:00",
  close_time: "21:00",
  days: [...PORTAL_DAYS.filter((day) => day !== PortalDay.SUNDAY)],
  report_days: 30,
  session_hours: 12,
  updated_at: "2026-11-12T03:00:00.000Z",
  updated_by: null,
  ...over,
});
