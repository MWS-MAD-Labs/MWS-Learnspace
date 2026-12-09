import { IepWeekFormText } from "#lib/constants/copy.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import type { Evidence } from "#lib/validation/iep-evidence.ts";
import { cleanPoints } from "./iep-narrative.ts";
import { canAchieve, entryErrors, includedGoalIds, toEntryBodies, toWeekNotesBody, weekNotesComplete, type EntryForms, type WeekNotesForm } from "./iep-evidence.ts";

// What the server takes to save or send a week: its version, the goals written and the notes.
// The notes of the month, written in the last week of the month only.
export type MonthForm = { observation: string; recommendations: string[] };

export const monthFormOf = (evidence: Evidence): MonthForm => ({ observation: evidence.month_observation, recommendations: evidence.month_recommendations.length > 0 ? [...evidence.month_recommendations] : [""] });

export const monthComplete = (month: MonthForm): boolean => month.observation.trim() !== "" && cleanPoints(month.recommendations).length > 0;

export function weekBody(evidence: Evidence, forms: EntryForms, notes: WeekNotesForm, month: MonthForm | null = null): Record<string, unknown> {
  const monthBody = month && evidence.last_week_of_month ? { month_observation: month.observation.trim(), month_recommendations: cleanPoints(month.recommendations) } : {};
  return { week_starting: evidence.week_starting, expected_version: evidence.version, entries: toEntryBodies(forms, evidence.goals), ...toWeekNotesBody(notes), ...monthBody };
}

export const entriesComplete = (forms: EntryForms): boolean => includedGoalIds(forms).length > 0 && includedGoalIds(forms).every((id) => Object.keys(entryErrors(forms[id]!)).length === 0);

// The one line that says what a week still lacks before it can be sent; null when it is ready.
export function submitHold(evidence: Evidence, forms: EntryForms, notes: WeekNotesForm, month: MonthForm = monthFormOf(evidence)): IepWeekFormText | null {
  if (!entriesComplete(forms)) return IepWeekFormText.NEED_ENTRIES;
  if (!weekNotesComplete(notes)) return IepWeekFormText.NEED_NOTES;
  if (evidence.last_week_of_month && !monthComplete(month)) return IepWeekFormText.NEED_MONTH;
  if (evidence.attachments.length < LIMITS.IEP_ATTACHMENTS_MIN) return IepWeekFormText.NEED_PHOTOS;
  return null;
}

// Goals not achieved this week come back next week.
export const carriedCount = (forms: EntryForms): number => includedGoalIds(forms).filter((id) => !(forms[id]!.achieved && canAchieve(forms[id]!.score))).length;

export const carryText = (count: number): string => `${count} ${count === 1 ? "goal" : "goals"} will carry over to next week`;

