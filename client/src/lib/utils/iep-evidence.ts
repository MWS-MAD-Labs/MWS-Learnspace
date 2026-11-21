import { IepEvidenceFormText, IepEvidenceStateLabel, IepEvidenceText, IepPeriodText } from "#lib/constants/copy.ts";
import { IepEvidenceState } from "#lib/constants/iep.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { BadgeTone } from "#lib/constants/ui.ts";
import type { Evidence, EvidenceEntry, EvidenceEntryBody, EvidenceGoal } from "#lib/validation/iep-evidence.ts";
import { addDays, shortDateLabel, shortMonthLabel, weekRange, monthYearLabel } from "./school-date.ts";
import type { SelectOption } from "./select.ts";

// How many of the goals of a week have an entry, and how many of the entries confirm an achievement.
export function evidenceSummary(goals: readonly EvidenceGoal[], entries: readonly EvidenceEntry[]): { written: number; total: number; achieved: number } {
  const written = goals.filter((goal) => entries.some((entry) => entry.goal_id === goal.id)).length;
  return { written, total: goals.length, achieved: entries.filter((entry) => entry.achievement_confirmed).length };
}

export const EVIDENCE_STATE_LABEL: Record<IepEvidenceState, IepEvidenceStateLabel> = {
  [IepEvidenceState.NOT_STARTED]: IepEvidenceStateLabel.NOT_STARTED,
  [IepEvidenceState.DRAFT]: IepEvidenceStateLabel.DRAFT,
  [IepEvidenceState.SUBMITTED]: IepEvidenceStateLabel.SUBMITTED,
};

export const EVIDENCE_STATE_TONE: Record<IepEvidenceState, BadgeTone> = {
  [IepEvidenceState.NOT_STARTED]: BadgeTone.NEUTRAL,
  [IepEvidenceState.DRAFT]: BadgeTone.WARNING,
  [IepEvidenceState.SUBMITTED]: BadgeTone.SUCCESS,
};

// The two ways a goal can leave the week. The form keeps a boolean, the choice shows it as two options.
export enum GoalAfterWeek {
  ACTIVE = "ACTIVE",
  ACHIEVED = "ACHIEVED",
}

export const SCORES = Array.from({ length: LIMITS.IEP_SCORE_MAX - LIMITS.IEP_SCORE_MIN + 1 }, (_, index) => String(LIMITS.IEP_SCORE_MIN + index));

// ---- Weeks

export const mondayOf = (isoDate: string) => weekRange(isoDate).from;

const WEEK_SPAN_DAYS = 6;

// The weeks the plans follow, as the server has them: four a month, the first from the start of the month and the last to its end,
// moved by hand where the school wanted. Names and ends of weeks come from here; until it is known, a week counts seven days.
export type CalendarWeek = { month: string; week_number: number; start_date: string; end_date: string };

let calendar: readonly CalendarWeek[] = [];
export const setWeekCalendar = (weeks: readonly CalendarWeek[]) => {
  calendar = weeks;
};

const DAYS_PER_WEEK = 7;
const MAX_WEEKS_BEFORE_KNOWN = 4;
const weekAt = (date: string): CalendarWeek | null => calendar.find((week) => week.start_date <= date && date <= week.end_date) ?? null;

export const weekOfMonth = (week: string) => weekAt(week)?.week_number ?? Math.min(MAX_WEEKS_BEFORE_KNOWN, Math.floor((Number(week.slice(8, 10)) - 1) / DAYS_PER_WEEK) + 1);
const monthStartOf = (week: string) => `${weekAt(week)?.month ?? week.slice(0, 7)}-01`;
export const weekEnd = (week: string) => weekAt(week)?.end_date ?? addDays(week, WEEK_SPAN_DAYS);
// The first day of the week a day is in; before the calendar is known, the Monday.
export const weekStart = (day: string) => weekAt(day)?.start_date ?? mondayOf(day);
export const weekName = (week: string) => `Week ${weekOfMonth(week)}, ${monthYearLabel(monthStartOf(week))}`;

// "Week 2, November 2026 (9 Nov to 15 Nov)".
export const weekLabel = (week: string) => `${weekName(week)} (${shortDateLabel(weekAt(week)?.start_date ?? week)} to ${shortDateLabel(weekEnd(week))})`;

// "Week 2, Nov", for a column or a list where the long name does not fit. The long name goes in a tooltip.
export const weekShortLabel = (week: string) => `Week ${weekOfMonth(week)}, ${shortMonthLabel(monthStartOf(week))}`;

// A week with a note about it: "Week 2, Nov (Not written)" in a cell, "Week 2, November 2026 (9 Nov to 15 Nov), Not written"
// where the long name has the room.
export const weekWithNote = (week: string, note: string, full = false) => (full ? `${weekLabel(week)}, ${note}` : `${weekShortLabel(week)} (${note})`);

// The title of the report of the week that is open: "Report for Week 2, Nov".
export const weekReportTitle = (week: string) => `${IepPeriodText.WEEK_REPORT} ${weekShortLabel(week)}`;

// The evidence of the week of today, when any was started.
export const currentWeekItem = <T extends { week_starting: string }>(weeks: readonly T[], today: string): T | null => weeks.find((week) => week.week_starting <= today && today <= weekEnd(week.week_starting)) ?? null;

// A week that starts after today cannot be written yet.
export const weekNotStarted = (week: string, today: string) => week > today;

// The weeks of the plan, first to last, with the ones that have no school marked.
export function planWeekOptions(weeks: readonly string[], noSchool: readonly string[] = []): SelectOption[] {
  return weeks.map((week) => ({ value: week, label: noSchool.includes(week) ? weekWithNote(week, IepEvidenceText.NO_SCHOOL_OPTION) : weekShortLabel(week) }));
}

// The week to open: this week when the plan covers it, else the last week that has started, else the first.
export function startingWeek(weeks: readonly string[], today: string): string {
  const thisWeek = weekStart(today);
  if (weeks.includes(thisWeek)) return thisWeek;
  const started = weeks.filter((week) => week < thisWeek);
  return started.at(-1) ?? weeks[0] ?? thisWeek;
}

// ---- Entry form of one goal

export type EntryForm = {
  included: boolean;
  score: string;
  achieved: boolean;
  strategy_support: string;
  response_outcome: string;
  strengths: string;
  support_needs: string;
  home_school_connection: string;
  activity: string;
  setting: string;
  frequency: string;
};

export type EntryField = Exclude<keyof EntryForm, "included" | "achieved">;
export type EntryErrors = Partial<Record<EntryField, string>>;

export const FIELD_LIMIT: Record<EntryField, number> = {
  score: 1,
  strategy_support: LIMITS.IEP_EVIDENCE_TEXT_MAX,
  response_outcome: LIMITS.IEP_EVIDENCE_OUTCOME_MAX,
  strengths: LIMITS.IEP_EVIDENCE_TEXT_MAX,
  support_needs: LIMITS.IEP_EVIDENCE_TEXT_MAX,
  home_school_connection: LIMITS.IEP_EVIDENCE_TEXT_MAX,
  activity: LIMITS.IEP_EVIDENCE_CONTEXT_MAX,
  setting: LIMITS.IEP_EVIDENCE_CONTEXT_MAX,
  frequency: LIMITS.IEP_EVIDENCE_CONTEXT_MAX,
};

export const emptyEntryForm = (goal: EvidenceGoal): EntryForm => ({
  included: false,
  score: "",
  achieved: false,
  // The goal's own strategy is the place to start from.
  strategy_support: goal.strategy_support,
  response_outcome: "",
  strengths: "",
  support_needs: "",
  home_school_connection: "",
  activity: "",
  setting: "",
  frequency: "",
});

export const entryFormOf = (entry: EvidenceEntry): EntryForm => ({
  included: true,
  score: String(entry.score),
  achieved: entry.achievement_confirmed,
  strategy_support: entry.strategy_support,
  response_outcome: entry.response_outcome,
  strengths: entry.strengths,
  support_needs: entry.support_needs,
  home_school_connection: entry.home_school_connection,
  activity: entry.activity ?? "",
  setting: entry.setting ?? "",
  frequency: entry.frequency ?? "",
});

export type EntryForms = Record<string, EntryForm>;

// Goals the caller may write in this week, each with the entry already saved or a blank form. A locked week has none.
export function entryFormsOf(evidence: Evidence): EntryForms {
  if (!evidence.can_write) return {};
  const saved = new Map(evidence.entries.map((entry) => [entry.goal_id, entry]));
  return Object.fromEntries(
    evidence.goals
      .filter((goal) => goal.can_write)
      .map((goal) => {
        const entry = saved.get(goal.id);
        return [goal.id, entry ? entryFormOf(entry) : emptyEntryForm(goal)];
      }),
  );
}

export const canAchieve = (score: string) => score !== "" && Number(score) >= LIMITS.IEP_ACHIEVED_SCORE_MIN;

const blankOrTooLong = (value: string, max: number) => value.trim() === "" || value.length > max;

export function entryErrors(form: EntryForm): EntryErrors {
  const errors: EntryErrors = {};
  if (!SCORES.includes(form.score)) errors.score = IepEvidenceFormText.SCORE_REQUIRED;
  if (blankOrTooLong(form.strategy_support, FIELD_LIMIT.strategy_support)) errors.strategy_support = IepEvidenceFormText.STRATEGY_REQUIRED;
  if (blankOrTooLong(form.response_outcome, FIELD_LIMIT.response_outcome)) errors.response_outcome = IepEvidenceFormText.RESPONSE_REQUIRED;
  if (blankOrTooLong(form.strengths, FIELD_LIMIT.strengths)) errors.strengths = IepEvidenceFormText.STRENGTHS_REQUIRED;
  if (blankOrTooLong(form.support_needs, FIELD_LIMIT.support_needs)) errors.support_needs = IepEvidenceFormText.SUPPORT_NEEDS_REQUIRED;
  if (blankOrTooLong(form.home_school_connection, FIELD_LIMIT.home_school_connection)) errors.home_school_connection = IepEvidenceFormText.HOME_SCHOOL_REQUIRED;
  return errors;
}

export const includedGoalIds = (forms: EntryForms) => Object.keys(forms).filter((goalId) => forms[goalId]!.included);

export const formsHaveErrors = (forms: EntryForms) => includedGoalIds(forms).some((goalId) => Object.keys(entryErrors(forms[goalId]!)).length > 0);

const optional = (value: string) => (value.trim() === "" ? null : value.trim());

export function toEntryBodies(forms: EntryForms, goals: readonly EvidenceGoal[]): EvidenceEntryBody[] {
  return goals
    .filter((goal) => forms[goal.id]?.included)
    .map((goal) => {
      const form = forms[goal.id]!;
      return {
        goal_id: goal.id,
        expected_goal_lifecycle_version: goal.lifecycle_version,
        score: Number(form.score),
        achievement_confirmed: form.achieved && canAchieve(form.score),
        strategy_support: form.strategy_support.trim(),
        response_outcome: form.response_outcome.trim(),
        strengths: form.strengths.trim(),
        support_needs: form.support_needs.trim(),
        home_school_connection: form.home_school_connection.trim(),
        activity: optional(form.activity),
        setting: optional(form.setting),
        frequency: optional(form.frequency),
      };
    });
}
