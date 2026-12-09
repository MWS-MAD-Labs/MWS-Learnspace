import { IepWeekFormText } from "#lib/constants/copy.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import type { Evidence } from "#lib/validation/iep-evidence.ts";
import { canAchieve, entryErrors, includedGoalIds, toEntryBodies, toWeekNotesBody, weekNotesComplete, type EntryForms, type WeekNotesForm } from "./iep-evidence.ts";

// What the server takes to save or send a week: its version, the goals written and the notes.
export function weekBody(evidence: Evidence, forms: EntryForms, notes: WeekNotesForm): Record<string, unknown> {
  return { week_starting: evidence.week_starting, expected_version: evidence.version, entries: toEntryBodies(forms, evidence.goals), ...toWeekNotesBody(notes) };
}

export const entriesComplete = (forms: EntryForms): boolean => includedGoalIds(forms).length > 0 && includedGoalIds(forms).every((id) => Object.keys(entryErrors(forms[id]!)).length === 0);

// The one line that says what a week still lacks before it can be sent; null when it is ready.
export function submitHold(evidence: Evidence, forms: EntryForms, notes: WeekNotesForm): IepWeekFormText | null {
  if (!entriesComplete(forms)) return IepWeekFormText.NEED_ENTRIES;
  if (!weekNotesComplete(notes)) return IepWeekFormText.NEED_NOTES;
  if (evidence.attachments.length < LIMITS.IEP_ATTACHMENTS_MIN) return IepWeekFormText.NEED_PHOTOS;
  return null;
}

// Goals not achieved this week come back next week.
export const carriedCount = (forms: EntryForms): number => includedGoalIds(forms).filter((id) => !(forms[id]!.achieved && canAchieve(forms[id]!.score))).length;

export const carryText = (count: number): string => `${count} ${count === 1 ? "goal" : "goals"} will carry over to next week`;

