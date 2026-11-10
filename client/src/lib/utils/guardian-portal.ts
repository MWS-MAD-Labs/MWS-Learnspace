import { SCHOOL_TIME_ZONE } from "#lib/constants/attendance.ts";
import { FamilyPortalText, PortalDayLabel } from "#lib/constants/copy.ts";
import { PORTAL_DAYS, PortalDay } from "#lib/constants/guardian-portal.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { shortDateLabel, todayIn } from "./school-date.ts";
import type { GuardianPortal, GuardianPortalBody } from "#lib/validation/guardian-portal.ts";
import { TIME_PATTERN } from "#lib/validation/school-hour.ts";

export type PortalForm = {
  open: boolean;
  opens: string;
  closes: string;
  days: PortalDay[];
  reportDays: string;
  // The reading period has no end when this is on, whatever the number says.
  noLimit: boolean;
  sessionHours: string;
};

export const PORTAL_DAY_OPTIONS = PORTAL_DAYS.map((value) => ({ value, label: PortalDayLabel[value] }));

export const portalFormOf = (portal: GuardianPortal): PortalForm => ({
  open: portal.is_open,
  opens: portal.open_time,
  closes: portal.close_time,
  days: [...portal.days],
  reportDays: portal.report_days === null ? "" : String(portal.report_days),
  noLimit: portal.report_days === null,
  sessionHours: String(portal.session_hours),
});

const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
const whole = (value: string, min: number, max: number) => /^\d+$/.test(value.trim()) && Number(value) >= min && Number(value) <= max;

export type PortalErrors = Partial<Record<"days" | "opens" | "closes" | "reportDays" | "sessionHours", FamilyPortalText>>;

export function portalErrors(form: PortalForm): PortalErrors {
  const errors: PortalErrors = {};
  if (form.days.length === 0) errors.days = FamilyPortalText.DAYS_REQUIRED;
  if (!TIME_PATTERN.test(form.opens)) errors.opens = FamilyPortalText.TIME_REQUIRED;
  if (!TIME_PATTERN.test(form.closes)) errors.closes = FamilyPortalText.TIME_REQUIRED;
  else if (!errors.opens && minutes(form.opens) >= minutes(form.closes)) errors.closes = FamilyPortalText.TIME_ORDER;
  if (!form.noLimit && !whole(form.reportDays, LIMITS.GUARDIAN_PORTAL_REPORT_DAYS_MIN, LIMITS.GUARDIAN_PORTAL_REPORT_DAYS_MAX)) errors.reportDays = FamilyPortalText.REPORT_DAYS_INVALID;
  if (!whole(form.sessionHours, LIMITS.GUARDIAN_PORTAL_SESSION_HOURS_MIN, LIMITS.GUARDIAN_PORTAL_SESSION_HOURS_MAX)) errors.sessionHours = FamilyPortalText.SESSION_INVALID;
  return errors;
}

export const hasPortalErrors = (errors: PortalErrors) => Object.keys(errors).length > 0;

export const toPortalBody = (form: PortalForm): GuardianPortalBody => ({
  is_open: form.open,
  open_time: form.opens,
  close_time: form.closes,
  days: PORTAL_DAYS.filter((day) => form.days.includes(day)),
  report_days: form.noLimit ? null : Number(form.reportDays),
  session_hours: Number(form.sessionHours),
});

// The setting in words, for someone who may look but not change.
export function portalSummary(portal: GuardianPortal): { label: string; value: string }[] {
  const picked = PORTAL_DAY_OPTIONS.filter((option) => portal.days.includes(option.value)).map((option) => option.label);
  return [
    { label: FamilyPortalText.OPEN_LABEL, value: portal.is_open ? FamilyPortalText.YES : FamilyPortalText.NO },
    { label: FamilyPortalText.DAYS_LEGEND, value: picked.join(", ") },
    { label: FamilyPortalText.OPENS_LABEL, value: portal.open_time },
    { label: FamilyPortalText.CLOSES_LABEL, value: portal.close_time },
    { label: FamilyPortalText.REPORT_DAYS_LABEL, value: portal.report_days === null ? FamilyPortalText.NO_LIMIT : String(portal.report_days) },
    { label: FamilyPortalText.SESSION_LABEL, value: String(portal.session_hours) },
  ];
}

// "Last changed by sari@school.id, 12 Nov", or that it never was.
export const lastChanged = (portal: GuardianPortal) =>
  portal.updated_by === null ? FamilyPortalText.NEVER_CHANGED : `${FamilyPortalText.LAST_CHANGED} ${portal.updated_by}, ${shortDateLabel(todayIn(SCHOOL_TIME_ZONE, new Date(portal.updated_at)))}`;
