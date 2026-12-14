import { FamilyPortalChoice, FamilyPortalText, PeriodStateLabel } from "#lib/constants/copy.ts";
import { GuardianAccessMode, PortalPeriodState } from "#lib/constants/guardian-portal.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { BadgeTone, type TableColumn } from "#lib/constants/ui.ts";
import type { PortalPeriod, PortalPeriodBody } from "#lib/validation/guardian-portal.ts";
import { daysBetween, weekdayDateLabel } from "./school-date.ts";
import type { SelectOption } from "./select.ts";

// ---- The two selects. Each value is the hours or the days it stands for, "none" for no limit.

export const SESSION_OPTIONS: SelectOption[] = [
  { value: "1", label: FamilyPortalChoice.SESSION_HOUR },
  { value: "12", label: FamilyPortalChoice.SESSION_HALF_DAY },
  { value: "24", label: FamilyPortalChoice.SESSION_DAY },
  { value: "168", label: FamilyPortalChoice.SESSION_WEEK },
];

export const NO_LIMIT = "none";

export const READING_OPTIONS: SelectOption[] = [
  { value: "30", label: FamilyPortalChoice.READ_MONTH },
  { value: "90", label: FamilyPortalChoice.READ_QUARTER },
  { value: NO_LIMIT, label: FamilyPortalChoice.READ_ALWAYS },
];

// A setting saved with a number that is not a choice (set another way) is still shown, by its number.
export const sessionChoice = (hours: number): string => String(hours);
export const readingChoice = (days: number | null): string => (days === null ? NO_LIMIT : String(days));

export const sessionOptionsFor = (hours: number): SelectOption[] => (SESSION_OPTIONS.some((option) => option.value === String(hours)) ? SESSION_OPTIONS : [...SESSION_OPTIONS, { value: String(hours), label: `${hours} hours` }]);
export const readingOptionsFor = (days: number | null): SelectOption[] =>
  days === null || READING_OPTIONS.some((option) => option.value === String(days)) ? READING_OPTIONS : [{ value: String(days), label: `${days} days` }, ...READING_OPTIONS];

export const readingDaysOf = (value: string): number | null => (value === NO_LIMIT ? null : Number(value));

// ---- The periods

export enum PeriodColumn {
  NAME = "name",
  OPENS = "opens",
  CLOSES = "closes",
  DUE = "due",
  STATUS = "status",
  ACTIONS = "actions",
}

export const PERIOD_COLUMNS: readonly TableColumn[] = [
  { key: PeriodColumn.NAME, label: FamilyPortalText.COLUMN_NAME },
  { key: PeriodColumn.OPENS, label: FamilyPortalText.COLUMN_OPENS },
  { key: PeriodColumn.CLOSES, label: FamilyPortalText.COLUMN_CLOSES },
  { key: PeriodColumn.DUE, label: FamilyPortalText.COLUMN_DUE },
  { key: PeriodColumn.STATUS, label: FamilyPortalText.COLUMN_STATUS },
  { key: PeriodColumn.ACTIONS, label: "", accessibleLabel: FamilyPortalText.COLUMN_ACTIONS, width: "3rem" },
];

export const PERIOD_STATE_LABEL: Record<PortalPeriodState, PeriodStateLabel> = {
  [PortalPeriodState.UPCOMING]: PeriodStateLabel.UPCOMING,
  [PortalPeriodState.OPEN]: PeriodStateLabel.OPEN,
  [PortalPeriodState.CLOSED]: PeriodStateLabel.CLOSED,
};

export const PERIOD_STATE_TONE: Record<PortalPeriodState, BadgeTone> = {
  [PortalPeriodState.UPCOMING]: BadgeTone.INFO,
  [PortalPeriodState.OPEN]: BadgeTone.SUCCESS,
  [PortalPeriodState.CLOSED]: BadgeTone.NEUTRAL,
};

// Above the title: "Open · Reports for November until Fri, 18 Dec 2026", the period that is open, else the next one.
export function portalEyebrow(isOpen: boolean, mode: GuardianAccessMode, periods: readonly Pick<PortalPeriod, "name" | "state" | "opens_on" | "closes_on">[]): string {
  if (!isOpen) return FamilyPortalText.STATUS_CLOSED;
  if (mode === GuardianAccessMode.ALWAYS) return FamilyPortalText.STATUS_OPEN;
  const open = periods.find((period) => period.state === PortalPeriodState.OPEN);
  if (open) return `${FamilyPortalText.STATUS_OPEN} · ${open.name} ${FamilyPortalText.UNTIL} ${weekdayDateLabel(open.closes_on)}`;
  const next = periods.filter((period) => period.state === PortalPeriodState.UPCOMING).sort((a, b) => a.opens_on.localeCompare(b.opens_on))[0];
  return next ? `${FamilyPortalText.STATUS_CLOSED} · ${next.name} ${FamilyPortalText.OPENS_ON} ${weekdayDateLabel(next.opens_on)}` : FamilyPortalText.STATUS_CLOSED;
}

// The periods are shown only to a school that chose them; an always open portal does not use them.
export const showsPeriods = (mode: GuardianAccessMode) => mode === GuardianAccessMode.PERIODS;

export const accessModeOptions = (canManage: boolean) => [
  { value: GuardianAccessMode.ALWAYS, label: FamilyPortalText.MODE_ALWAYS, disabled: !canManage },
  { value: GuardianAccessMode.PERIODS, label: FamilyPortalText.MODE_PERIODS, disabled: !canManage },
];

export const accessModeAbout = (mode: GuardianAccessMode) => (mode === GuardianAccessMode.ALWAYS ? FamilyPortalText.MODE_ALWAYS_ABOUT : FamilyPortalText.MODE_PERIODS_ABOUT);

// A period that is over is quiet in the list.
export const periodRowClass = (period: Pick<PortalPeriod, "state">) => (period.state === PortalPeriodState.CLOSED ? "past" : undefined);

export function periodCell(period: PortalPeriod, key: string): string {
  switch (key) {
    case PeriodColumn.NAME:
      return period.name;
    case PeriodColumn.OPENS:
      return weekdayDateLabel(period.opens_on);
    case PeriodColumn.CLOSES:
      return weekdayDateLabel(period.closes_on);
    case PeriodColumn.DUE:
      return weekdayDateLabel(period.fill_deadline);
    default:
      return "";
  }
}

// ---- The form of a period

export type PeriodForm = { id: string | null; name: string; opens: string; closes: string; due: string; coversFrom: string; coversTo: string };

export const emptyPeriodForm = (): PeriodForm => ({ id: null, name: "", opens: "", closes: "", due: "", coversFrom: "", coversTo: "" });

export const periodFormOf = (period: PortalPeriod): PeriodForm => ({
  id: period.id,
  name: period.name,
  opens: period.opens_on,
  closes: period.closes_on,
  due: period.fill_deadline,
  coversFrom: period.covers_from ?? "",
  coversTo: period.covers_to ?? "",
});

export const toPeriodBody = (form: PeriodForm): PortalPeriodBody => ({
  name: form.name.trim(),
  opens_on: form.opens,
  closes_on: form.closes,
  fill_deadline: form.due,
  covers_from: form.coversFrom === "" ? null : form.coversFrom,
  covers_to: form.coversTo === "" ? null : form.coversTo,
});

export type PeriodErrors = Partial<Record<"name" | "opens" | "closes" | "due" | "covers", FamilyPortalText>>;

const shares = (left: { opens: string; closes: string }, other: PortalPeriod) => left.opens <= other.closes_on && other.opens_on <= left.closes;

// The same rules the server holds to, with the other periods to check against, so most mistakes are said before Save.
export function periodErrors(form: PeriodForm, others: readonly PortalPeriod[]): PeriodErrors {
  const errors: PeriodErrors = {};
  if (form.name.trim() === "") errors.name = FamilyPortalText.NAME_REQUIRED;
  if (form.opens === "") errors.opens = FamilyPortalText.DATE_REQUIRED;
  if (form.closes === "") errors.closes = FamilyPortalText.DATE_REQUIRED;
  else if (form.opens !== "" && form.closes < form.opens) errors.closes = FamilyPortalText.DATE_ORDER;
  else if (form.opens !== "" && daysBetween(form.opens, form.closes) + 1 > LIMITS.GUARDIAN_PERIOD_DAYS_MAX) errors.closes = FamilyPortalText.TOO_LONG;
  else if (form.opens !== "" && others.some((other) => other.id !== form.id && shares(form, other))) errors.closes = FamilyPortalText.OVERLAP;
  if (form.due === "") errors.due = FamilyPortalText.DATE_REQUIRED;
  else if (form.opens !== "" && form.due >= form.opens) errors.due = FamilyPortalText.DUE_ORDER;
  if ((form.coversFrom === "") !== (form.coversTo === "")) errors.covers = FamilyPortalText.COVERS_TOGETHER;
  else if (form.coversFrom !== "" && form.coversTo < form.coversFrom) errors.covers = FamilyPortalText.COVERS_ORDER;
  else if (form.coversTo !== "" && form.due !== "" && form.coversTo > form.due) errors.covers = FamilyPortalText.COVERS_DEADLINE;
  return errors;
}

export const hasPeriodErrors = (errors: PeriodErrors) => Object.keys(errors).length > 0;
