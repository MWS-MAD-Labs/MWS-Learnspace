import { WEEKLY_SECTION_TITLE, WeeklySection, weekNotesComplete, weekNotesOf, weeklySectionId, weeklySectionNumber } from "./iep-evidence.ts";
import { IepClosingText, IepMidText, IepMonthSectionText, IepNoteText, IepPlanText, IepText } from "#lib/constants/copy.ts";
import type { SectionItem } from "#lib/stores/iep-design.svelte.ts";
import type { Evidence } from "#lib/validation/iep-evidence.ts";

// What the week still asks for, for the border of a section and the tick in the list of sections.
export const goalsWritten = (evidence: Evidence | null) => (evidence?.entries.length ?? 0) > 0;
export const notesWritten = (evidence: Evidence | null) => (evidence ? weekNotesComplete(weekNotesOf(evidence)) : false);

type WeeklyState = { evidence: Evidence | null; attachments: number; withReport: boolean; reportMade: boolean };

// The sections of the IEP of the week for the card beside the page: those that hold something are ticked. A week with no school has no notes;
// the report is a section only on the page that shows it.
export function weeklySectionItems({ evidence, attachments, withReport, reportMade }: WeeklyState): SectionItem[] {
  if (!evidence) return [];
  const items: [WeeklySection, boolean][] = [
    [WeeklySection.GOALS, goalsWritten(evidence)],
    ...(evidence.no_school ? [] : ([[WeeklySection.NOTES, notesWritten(evidence)]] as [WeeklySection, boolean][])),
    [WeeklySection.ATTACHMENTS, attachments > 0],
    [WeeklySection.VERSIONS, evidence.version > 0],
    ...(withReport ? ([[WeeklySection.REPORT, reportMade]] as [WeeklySection, boolean][]) : []),
  ];
  return items.map(([section, filled]) => ({ id: weeklySectionId(section), number: weeklySectionNumber(section), label: WEEKLY_SECTION_TITLE[section], filled }));
}

// The addresses of the sections of the month, and the list for the card beside the page.
export const MONTH_SECTION = { GOALS: "month-goals", NOTES: "month-notes", NARRATIVE: "month-narrative", RECOMMENDATIONS: "month-recommendations", WEEKS: "month-weeks", REPORT: "month-report" } as const;

type MonthState = { goals: number; notes: number; narrative: boolean; recommendations: boolean; weeksReported: boolean; reported: boolean };

export function monthSectionItems({ goals, notes, narrative, recommendations, weeksReported, reported }: MonthState): SectionItem[] {
  const list: [string, string, boolean][] = [
    [MONTH_SECTION.GOALS, IepMonthSectionText.GOALS_PROGRESS, goals > 0],
    [MONTH_SECTION.NOTES, IepMonthSectionText.NOTES, notes > 0],
    [MONTH_SECTION.NARRATIVE, IepMonthSectionText.NARRATIVE, narrative],
    [MONTH_SECTION.RECOMMENDATIONS, IepMonthSectionText.RECOMMENDATIONS, recommendations],
    [MONTH_SECTION.WEEKS, IepMonthSectionText.WEEKS, weeksReported],
    [MONTH_SECTION.REPORT, IepMonthSectionText.REPORT, reported],
  ];
  return list.map(([id, label, filled], index) => ({ id, number: index + 1, label, filled }));
}

// The sections of the mid semester document: the scores of its goals, what is said of each goal, what the parents are asked to do, its months and its report.
export const MID_SECTION = { TARGETS: "mid-targets", GOALS: "mid-goals", ACHIEVEMENT: "mid-achievement", RECOMMENDATIONS: "mid-recommendations", MONTHS: "mid-months", REPORT: "mid-report" } as const;

type MidState = { goals: number; achievement: boolean; recommendations: boolean; monthsReported: boolean; reported: boolean };

export function midSectionItems({ goals, achievement, recommendations, monthsReported, reported }: MidState): SectionItem[] {
  const list: [string, string, boolean][] = [
    [MID_SECTION.TARGETS, IepMidText.GOALS, goals > 0],
    [MID_SECTION.GOALS, IepMonthSectionText.GOALS_PROGRESS, goals > 0],
    [MID_SECTION.ACHIEVEMENT, IepMidText.ACHIEVEMENT, achievement],
    [MID_SECTION.RECOMMENDATIONS, IepMonthSectionText.RECOMMENDATIONS, recommendations],
    [MID_SECTION.MONTHS, IepMidText.MONTHS, monthsReported],
    [MID_SECTION.REPORT, IepMidText.REPORT, reported],
  ];
  return list.map(([id, label, filled], index) => ({ id, number: index + 1, label, filled }));
}

// The addresses of the sections of the plan. The notes are a section only when the coordinator wrote some, so the numbers follow what is shown.
export const PLAN_SECTION = { SUMMARY: "plan-summary", CONTEXT: "plan-context", NOTES: "plan-notes", GOALS: "plan-goals" } as const;

// `summary` is given when the plan has its summaries above: whether any of them holds a report yet.
type PlanState = { summary?: boolean; context: boolean; notes: number; goals: number };

export function planSectionItems({ summary, context, notes, goals }: PlanState): SectionItem[] {
  const list: [string, string, boolean][] = [
    ...(summary === undefined ? [] : ([[PLAN_SECTION.SUMMARY, IepClosingText.SECTION, summary]] as [string, string, boolean][])),
    [PLAN_SECTION.CONTEXT, IepText.LEARNING_CONTEXT, context],
    ...(notes > 0 ? ([[PLAN_SECTION.NOTES, IepNoteText.PLAN_NOTES, true]] as [string, string, boolean][]) : []),
    [PLAN_SECTION.GOALS, IepPlanText.GOALS_TITLE, goals > 0],
  ];
  return list.map(([id, label, filled], index) => ({ id, number: index + 1, label, filled }));
}

// "November 2026" in two parts, the month and the year, for a card that puts the year under the month.
export const monthLabelParts = (label: string): { name: string; year: string } => {
  const [name = "", year = ""] = label.split(" ");
  return { name, year };
};
