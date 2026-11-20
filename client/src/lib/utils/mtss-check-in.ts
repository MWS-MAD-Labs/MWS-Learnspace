import { CheckInText, SkipReasonText, WeeklyFocusText } from "#lib/constants/copy.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { MtssInterventionStatus, MtssProgressMode, MtssSkipReason, MtssWeeklyFocus, type MtssSignal } from "#lib/constants/mtss.ts";
import type { CheckInBody, MtssCheckIn, MtssIntervention } from "#lib/validation/mtss.ts";
import { parseNumber, SIGNAL_LABEL } from "./mtss-intervention.ts";
import { addDays, daysBetween, isIsoDate, maxDate, shortDateLabel } from "./school-date.ts";

export const SKIP_REASON_LABEL: Record<MtssSkipReason, SkipReasonText> = {
  [MtssSkipReason.STUDENT_ABSENT]: SkipReasonText.STUDENT_ABSENT,
  [MtssSkipReason.SCHOOL_HOLIDAY]: SkipReasonText.SCHOOL_HOLIDAY,
  [MtssSkipReason.SCHEDULE_CONFLICT]: SkipReasonText.SCHEDULE_CONFLICT,
  [MtssSkipReason.TEACHER_UNAVAILABLE]: SkipReasonText.TEACHER_UNAVAILABLE,
};

export const WEEKLY_FOCUS_LABEL: Record<MtssWeeklyFocus, WeeklyFocusText> = {
  [MtssWeeklyFocus.CONTINUE]: WeeklyFocusText.CONTINUE,
  [MtssWeeklyFocus.TRY_SOMETHING_NEW]: WeeklyFocusText.TRY_SOMETHING_NEW,
  [MtssWeeklyFocus.NEEDS_SUPPORT]: WeeklyFocusText.NEEDS_SUPPORT,
};

// What is typed or chosen for a check-in. A number is kept as typed.
export type CheckInForm = {
  date: string;
  performed: boolean | null;
  skip_reason: MtssSkipReason | null;
  value: string;
  signal: MtssSignal | null;
  weekly_focus: MtssWeeklyFocus | null;
  note: string;
};

export const emptyCheckInForm = (today: string): CheckInForm => ({ date: today, performed: null, skip_reason: null, value: "", signal: null, weekly_focus: null, note: "" });

export const formFromCheckIn = (checkIn: MtssCheckIn): CheckInForm => ({
  date: checkIn.date,
  performed: checkIn.performed,
  skip_reason: checkIn.skip_reason,
  value: checkIn.value === null ? "" : String(checkIn.value),
  signal: checkIn.signal,
  weekly_focus: checkIn.weekly_focus,
  note: checkIn.note ?? "",
});

// The days a check-in may be written for: since the intervention started, and not more than a week back.
export const checkInDateRange = (startedOn: string, today: string) => ({ min: maxDate(startedOn, addDays(today, -LIMITS.MTSS_CHECK_IN_BACKDATE_DAYS)), max: today });

// A check-in can be added when the next one is due, or when it is late. Before that the button waits. The server is more open: it
// takes a check-in on any day of the range, so this is the rule of the screen.
export const canAddCheckIn = (intervention: MtssIntervention, today: string) =>
  intervention.can_check_in && intervention.status === MtssInterventionStatus.ACTIVE && intervention.next_check_in_due !== null && intervention.next_check_in_due <= today;

// The day a check-in opens on: the day it was due, or the first day it may still be written for when that is further back.
export function defaultCheckInDate(intervention: MtssIntervention, today: string): string {
  const range = checkInDateRange(intervention.started_on, today);
  const due = intervention.next_check_in_due ?? today;
  return due < range.min ? range.min : due > range.max ? range.max : due;
}

// What the dialog says about a late check-in: the day it was due, and that a day further back than the range cannot be written.
export function lateNote(intervention: MtssIntervention, today: string): string | null {
  const due = intervention.next_check_in_due;
  if (due === null || due >= today) return null;
  const range = checkInDateRange(intervention.started_on, today);
  return due < range.min ? CheckInText.LATE_LIMIT : `${CheckInText.LATE_DUE} ${shortDateLabel(due)}.`;
}

// What the button says: Check-In when it can be used, and how long until then while it waits.
export function checkInButtonLabel(intervention: MtssIntervention, today: string): string {
  if (canAddCheckIn(intervention, today) || intervention.next_check_in_due === null) return CheckInText.ADD;
  const days = daysBetween(today, intervention.next_check_in_due);
  return `${CheckInText.ADD} ${CheckInText.COUNTDOWN} ${days} ${days === 1 ? CheckInText.DAY : CheckInText.DAYS}`;
}

export type CheckInFormErrors = Partial<Record<"date" | "result" | "value" | "signal" | "focus" | "reason", string>>;

// What is wrong with a check-in, as the server judges it: a result is needed, then a value or a level and a focus for a session
// that happened, or a reason for one that did not.
export function checkInErrors(form: CheckInForm, intervention: MtssIntervention, today: string, editing = false, taken: readonly string[] = []): CheckInFormErrors {
  const errors: CheckInFormErrors = {};
  const range = checkInDateRange(intervention.started_on, today);
  if (!editing && (!isDate(form.date) || form.date < range.min || form.date > range.max)) errors.date = CheckInText.ERROR_DATE;
  else if (!editing && taken.includes(form.date)) errors.date = CheckInText.ERROR_DATE_TAKEN;
  if (form.performed === null) {
    errors.result = CheckInText.ERROR_RESULT;
    return errors;
  }
  if (!form.performed) {
    if (form.skip_reason === null) errors.reason = CheckInText.ERROR_REASON;
    return errors;
  }
  if (intervention.goal.mode === MtssProgressMode.QUANTITATIVE) {
    if (parseNumber(form.value) === null) errors.value = CheckInText.ERROR_VALUE;
  } else if (form.signal === null) {
    errors.signal = CheckInText.ERROR_LEVEL;
  }
  if (form.weekly_focus === null) errors.focus = CheckInText.ERROR_FOCUS;
  return errors;
}

const isDate = (value: string) => {
  try {
    return isIsoDate(value);
  } catch {
    return false;
  }
};

export const hasCheckInErrors = (errors: CheckInFormErrors) => Object.keys(errors).length > 0;

// The request, from a form that has no errors. What does not fit the result is left null.
export function checkInBody(form: CheckInForm, intervention: MtssIntervention): CheckInBody | null {
  if (form.performed === null) return null;
  const note = form.note.trim() === "" ? null : form.note.trim();
  if (!form.performed) return { date: form.date, performed: false, skip_reason: form.skip_reason, value: null, signal: null, note, weekly_focus: null };
  const quantitative = intervention.goal.mode === MtssProgressMode.QUANTITATIVE;
  return {
    date: form.date,
    performed: true,
    skip_reason: null,
    value: quantitative ? parseNumber(form.value) : null,
    signal: quantitative ? null : form.signal,
    note,
    weekly_focus: form.weekly_focus,
  };
}

// What a check-in measured, as the table shows it: the number with its unit, or the level. Nothing for a skipped session.
export function checkInValueLabel(checkIn: MtssCheckIn, intervention: MtssIntervention): string {
  if (!checkIn.performed) return "";
  if (checkIn.value !== null) return intervention.goal.unit ? `${checkIn.value} ${intervention.goal.unit}` : String(checkIn.value);
  return checkIn.signal ? SIGNAL_LABEL[checkIn.signal] : "";
}
