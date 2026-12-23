import { IepEvidenceFormText, IepEvidenceStateLabel, IepEvidenceText, IepPeriodText, IepScoreMeaning, IepScoreName, IepWeekPlanStatusLabel, IepWeeklySectionText } from "#lib/constants/copy.ts";
import { IepEvidenceState } from "#lib/constants/iep.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { BadgeTone } from "#lib/constants/ui.ts";
import type { Evidence, EvidenceEntry, EvidenceEntryBody, EvidenceGoal, EvidenceWeekNotesBody } from "#lib/validation/iep-evidence.ts";
import { cleanPoints } from "./points.ts";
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

// "Week 2, November 2026 | 9 – 15", or "Week 4, November 2026 | 30 Nov – 6 Dec" when the days run into another month.
export const weekLabel = (week: string) => {
  const start = weekAt(week)?.start_date ?? week;
  const end = weekEnd(week);
  const sameMonth = start.slice(0, 7) === end.slice(0, 7);
  return `${weekName(week)} | ${sameMonth ? `${Number(start.slice(8, 10))}` : shortDateLabel(start)} – ${sameMonth ? Number(end.slice(8, 10)) : shortDateLabel(end)}`;
};

// The same label in two parts, for a line that separates its items with a dot: "Week 2, November 2026" and "9 – 15".
export const weekLabelParts = (week: string): [string, string] => {
  const [name = "", range = ""] = weekLabel(week).split(" | ");
  return [name, range];
};

// "Week 2, Nov", for a column or a list where the long name does not fit. The long name goes in a tooltip.
// "Week 2": the week under its month, which the heading above says already.
export const weekNumberLabel = (week: string) => `Week ${weekOfMonth(week)}`;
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
};

export type EntryField = Exclude<keyof EntryForm, "included" | "achieved">;
export type EntryErrors = Partial<Record<EntryField, string>>;

export const FIELD_LIMIT: Record<EntryField, number> = {
  score: 1,
  strategy_support: LIMITS.IEP_EVIDENCE_TEXT_MAX,
  response_outcome: LIMITS.IEP_EVIDENCE_OUTCOME_MAX,
};

export const emptyEntryForm = (goal: EvidenceGoal): EntryForm => ({
  included: false,
  score: "",
  achieved: false,
  // The goal's own strategy is the place to start from.
  strategy_support: goal.strategy_support,
  response_outcome: "",
});

export const entryFormOf = (entry: EvidenceEntry): EntryForm => ({
  included: true,
  score: String(entry.score),
  achieved: entry.achievement_confirmed,
  strategy_support: entry.strategy_support,
  response_outcome: entry.response_outcome,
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
  return errors;
}

export const includedGoalIds = (forms: EntryForms) => Object.keys(forms).filter((goalId) => forms[goalId]!.included);

export const formsHaveErrors = (forms: EntryForms) => includedGoalIds(forms).some((goalId) => Object.keys(entryErrors(forms[goalId]!)).length > 0);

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
      };
    });
}

// ---- The notes of the whole week: the strengths, the challenges with a special note, and the points for the home

export type WeekNotesForm = { strengths: string; challenges: string; special_note: string; home_school_points: string[] };
export type WeekNotesField = "strengths" | "challenges" | "special_note";
export type WeekNotesErrors = Partial<Record<WeekNotesField | "home_school_points", string>>;

export const WEEK_NOTES_LIMIT: Record<WeekNotesField, number> = {
  strengths: LIMITS.IEP_EVIDENCE_TEXT_MAX,
  challenges: LIMITS.IEP_EVIDENCE_TEXT_MAX,
  special_note: LIMITS.IEP_EVIDENCE_TEXT_MAX,
};

export const emptyWeekNotes = (): WeekNotesForm => ({ strengths: "", challenges: "", special_note: "", home_school_points: [""] });

// A week that has no points yet shows one empty row to write in.
export const weekNotesOf = (evidence: Evidence): WeekNotesForm => ({
  strengths: evidence.strengths,
  challenges: evidence.challenges,
  special_note: evidence.special_note ?? "",
  home_school_points: evidence.home_school_points.length > 0 ? [...evidence.home_school_points] : [""],
});

// What a week asks for before it is submitted. A draft only keeps within the limits; the limits are held by the fields themselves.
export function weekNotesErrors(notes: WeekNotesForm): WeekNotesErrors {
  const errors: WeekNotesErrors = {};
  if (notes.strengths.trim() === "") errors.strengths = IepEvidenceFormText.STRENGTHS_REQUIRED;
  if (notes.challenges.trim() === "") errors.challenges = IepEvidenceFormText.CHALLENGES_REQUIRED;
  if (cleanPoints(notes.home_school_points).length === 0) errors.home_school_points = IepEvidenceFormText.HOME_SCHOOL_REQUIRED;
  return errors;
}

export const weekNotesComplete = (notes: WeekNotesForm) => Object.keys(weekNotesErrors(notes)).length === 0;

export const toWeekNotesBody = (notes: WeekNotesForm): EvidenceWeekNotesBody => ({
  strengths: notes.strengths.trim(),
  challenges: notes.challenges.trim(),
  special_note: notes.special_note.trim() === "" ? null : notes.special_note.trim(),
  home_school_points: cleanPoints(notes.home_school_points),
});

// ---- The sections of a week, lettered in the order they are shown, so a letter is never skipped

export enum EvidenceSection {
  PROGRESS = "progress",
  STRENGTHS = "strengths",
  CHALLENGES = "challenges",
  HOME_SCHOOL = "home_school",
  DOCUMENTATION = "documentation",
}

const SECTION_TITLE: Record<EvidenceSection, IepEvidenceFormText> = {
  [EvidenceSection.PROGRESS]: IepEvidenceFormText.PROGRESS_TITLE,
  [EvidenceSection.STRENGTHS]: IepEvidenceFormText.STRENGTHS_TITLE,
  [EvidenceSection.CHALLENGES]: IepEvidenceFormText.CHALLENGES_TITLE,
  [EvidenceSection.HOME_SCHOOL]: IepEvidenceFormText.HOME_SCHOOL_TITLE,
  [EvidenceSection.DOCUMENTATION]: IepEvidenceFormText.DOCUMENTATION_TITLE,
};

const SECTION_ORDER = Object.values(EvidenceSection);

// "A. Progress Monitoring" ... "E. Documentation".
export const sectionTitle = (section: EvidenceSection) => `${String.fromCharCode(65 + SECTION_ORDER.indexOf(section))}. ${SECTION_TITLE[section]}`;

// The numbered sections of the IEP of the week, as the card of sections lists them. Only the first two are written with the pencil; the
// attachments are added in place, and the versions and the report are read.
export enum WeeklySection {
  GOALS = "goals",
  NOTES = "notes",
  ATTACHMENTS = "attachments",
  VERSIONS = "versions",
  REPORT = "report",
}

export const WEEKLY_SECTIONS = Object.values(WeeklySection);
export const WEEKLY_SECTION_TITLE: Record<WeeklySection, IepWeeklySectionText> = {
  [WeeklySection.GOALS]: IepWeeklySectionText.GOALS,
  [WeeklySection.NOTES]: IepWeeklySectionText.NOTES,
  [WeeklySection.ATTACHMENTS]: IepWeeklySectionText.ATTACHMENTS,
  [WeeklySection.VERSIONS]: IepWeeklySectionText.VERSIONS,
  [WeeklySection.REPORT]: IepWeeklySectionText.REPORT,
};
export const weeklySectionNumber = (section: WeeklySection) => WEEKLY_SECTIONS.indexOf(section) + 1;
// The address a section is jumped to by.
export const weeklySectionId = (section: WeeklySection) => `weekly-${section}`;

// ---- The scores: 1 to 5, each with a name and what it means

const SCORE_NAMES = [IepScoreName.ONE, IepScoreName.TWO, IepScoreName.THREE, IepScoreName.FOUR, IepScoreName.FIVE] as const;
const SCORE_MEANINGS = [IepScoreMeaning.ONE, IepScoreMeaning.TWO, IepScoreMeaning.THREE, IepScoreMeaning.FOUR, IepScoreMeaning.FIVE] as const;

export const scoreName = (score: number | string) => SCORE_NAMES[Number(score) - 1] ?? "";

// "1 (Not Yet Observed)", for the choice of a score.
export const scoreChoiceLabel = (score: string) => `${score} (${scoreName(score)})`;

export const SCORING_GUIDE = SCORE_NAMES.map((name, index) => ({ score: index + 1, name, meaning: SCORE_MEANINGS[index]! }));

// Where the week stands for the reader: the review of the coordinator once the week was sent, else how far it is written.
export function weekProgress(evidence: Pick<Evidence, "state" | "review_status">): { label: string; tone: BadgeTone } {
  switch (evidence.review_status) {
    case "IN_REVIEW":
      return { label: IepWeekPlanStatusLabel.IN_REVIEW, tone: BadgeTone.PRIMARY };
    case "APPROVED":
      return { label: IepWeekPlanStatusLabel.APPROVED, tone: BadgeTone.SUCCESS };
    case "REVISION_REQUESTED":
      return { label: IepWeekPlanStatusLabel.REVISION_REQUESTED, tone: BadgeTone.WARNING };
    default:
      return { label: EVIDENCE_STATE_LABEL[evidence.state], tone: EVIDENCE_STATE_TONE[evidence.state] };
  }
}

export type WeeklyGoalRow = { key: string; number: number | string | null; goal: string; strategy: string; score: number | null; outcome: string; achieved: boolean };

// A row for each goal of the week with what was written against it, and one for each entry of a goal no longer active (such as one achieved by this very week).
export function weeklyGoalRows(evidence: Pick<Evidence, "goals" | "entries">): WeeklyGoalRow[] {
  const rows: WeeklyGoalRow[] = evidence.goals.map((goal) => {
    const entry = evidence.entries.find((item) => item.goal_id === goal.id);
    return { key: goal.id, number: goal.short_goal_number ?? goal.number, goal: goal.goal_text, strategy: entry?.strategy_support || goal.strategy_support, score: entry?.score ?? null, outcome: entry?.response_outcome ?? "", achieved: entry?.achievement_confirmed ?? false };
  });
  for (const entry of evidence.entries) {
    if (evidence.goals.some((goal) => goal.id === entry.goal_id)) continue;
    rows.push({ key: entry.goal_id, number: null, goal: entry.goal_text, strategy: entry.strategy_support, score: entry.score, outcome: entry.response_outcome, achieved: entry.achievement_confirmed });
  }
  return rows;
}

export type WeeklyFieldKind = "text" | "score" | "achieved" | "points";
export type WeeklyField = { key: string; start: boolean; label: string; kind: WeeklyFieldKind; text: string; score: number | null; achieved: boolean; points: readonly string[] };

// The week as rows to read, as the Plan reads its goals: each goal with its strategy, score, outcome and whether it was achieved, one under the other, then the notes of the week.
// Only the goal is numbered, by its number in the Plan IEP when it has one, and only when there is more than one; `start` marks where a goal or the notes begin, to set them apart.
export function weeklyFieldRows(evidence: Pick<Evidence, "goals" | "entries" | "strengths" | "challenges" | "special_note" | "home_school_points">): WeeklyField[] {
  const goals = weeklyGoalRows(evidence);
  const base = { start: false, text: "", score: null, achieved: false, points: [] as readonly string[] };
  const fields: WeeklyField[] = [];
  goals.forEach((row, index) => {
    const n = goals.length > 1 ? ` ${row.number ?? index + 1}` : "";
    fields.push(
      { ...base, key: `goal-${row.key}`, start: index > 0, label: `${IepWeeklySectionText.COL_GOAL}${n}`, kind: "text", text: row.goal },
      { ...base, key: `strategy-${row.key}`, label: IepWeeklySectionText.COL_STRATEGY, kind: "text", text: row.strategy },
      { ...base, key: `score-${row.key}`, label: IepWeeklySectionText.COL_SCORE, kind: "score", score: row.score },
      { ...base, key: `outcome-${row.key}`, label: IepWeeklySectionText.COL_OUTCOME, kind: "text", text: row.outcome },
      { ...base, key: `achieved-${row.key}`, label: IepWeeklySectionText.COL_ACHIEVED, kind: "achieved", achieved: row.achieved },
    );
  });
  fields.push(
    { ...base, key: "strengths", start: goals.length > 0, label: IepWeeklySectionText.STRENGTHS, kind: "text", text: evidence.strengths ?? "" },
    { ...base, key: "challenges", label: IepWeeklySectionText.CHALLENGES, kind: "text", text: evidence.challenges ?? "" },
    { ...base, key: "special", label: IepWeeklySectionText.SPECIAL_NOTE, kind: "text", text: evidence.special_note ?? "" },
    { ...base, key: "home", label: IepWeeklySectionText.HOME_SCHOOL, kind: "points", points: evidence.home_school_points },
  );
  return fields;
}
