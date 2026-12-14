import { GuardianAccessMode, PortalPeriodState } from "#lib/constants/guardian-portal.ts";
import type { GuardianPortal, PortalPeriod } from "#lib/validation/guardian-portal.ts";

export const PERIOD_ID = "9a1b0000-0000-4000-8000-000000000001";
export const OTHER_PERIOD_ID = "9a1b0000-0000-4000-8000-000000000002";

// Periods, so the tests of the periods see them; the always open portal has its own.
export const portalFixture = (over: Partial<GuardianPortal> = {}): GuardianPortal => ({
  is_open: true,
  access_mode: GuardianAccessMode.PERIODS,
  report_days: 30,
  session_hours: 12,
  updated_at: "2026-11-12T03:00:00.000Z",
  updated_by: null,
  ...over,
});

export const periodFixture = (over: Partial<PortalPeriod> = {}): PortalPeriod => ({
  id: PERIOD_ID,
  name: "Reports for October",
  opens_on: "2026-10-26",
  closes_on: "2026-10-30",
  fill_deadline: "2026-10-24",
  covers_from: null,
  covers_to: null,
  state: PortalPeriodState.CLOSED,
  ...over,
});
