import { ClassReportStatus, ReportProgress, SCALE_LEVEL_NAMES, type ReportScale } from "#lib/constants/class-report.ts";
import { BadgeTone } from "#lib/constants/ui.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import type { ReportSection, StudentReportSubject } from "#lib/validation/class-report.ts";

export const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export const monthOf = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;

// A month from the address, or this month when it is missing or wrong.
export const readMonth = (value: string | null, now: Date = new Date()) => (value !== null && MONTH_PATTERN.test(value) ? value : monthOf(now));

export function shiftMonth(month: string, by: number) {
  const [year, number] = month.split("-").map(Number) as [number, number];
  return monthOf(new Date(year, number - 1 + by, 1));
}

export function monthLabel(month: string) {
  const [year, number] = month.split("-").map(Number) as [number, number];
  return `${MONTH_NAMES[number - 1]} ${year}`;
}

export const levelName = (scale: ReportScale, level: number) => SCALE_LEVEL_NAMES[scale][level - 1] ?? "";

export const progressTone = (progress: ReportProgress) =>
  progress === ReportProgress.DONE ? BadgeTone.SUCCESS : progress === ReportProgress.PARTIAL ? BadgeTone.WARNING : BadgeTone.NEUTRAL;

export const statusTone = (status: ClassReportStatus) =>
  status === ClassReportStatus.APPROVED ? BadgeTone.SUCCESS : status === ClassReportStatus.IN_REVIEW ? BadgeTone.INFO : BadgeTone.NEUTRAL;

// What the teacher of a subject has written of the class for the month: the focus and at least one objective.
export const sectionReady = (section: ReportSection) => section.focus.length > 0 && section.objectives.length > 0;

export type ObjectiveDraft = { key: string; id?: string; text: string };

export const draftObjectives = (objectives: readonly { id: string; text: string }[]): ObjectiveDraft[] => objectives.map((objective) => ({ key: objective.id, id: objective.id, text: objective.text }));

export const canAddObjective = (drafts: readonly ObjectiveDraft[]) => drafts.length < LIMITS.REPORT_OBJECTIVES_MAX;

// The body to save: blank objectives are dropped, as the server wants every one to have a text.
export const objectivesBody = (drafts: readonly ObjectiveDraft[]) => drafts.filter((draft) => draft.text.trim().length > 0).map((draft) => (draft.id ? { id: draft.id, text: draft.text } : { text: draft.text }));

// A level is kept only for an objective the subject still has.
export const levelsBody = (subject: StudentReportSubject, levels: Record<string, number>) =>
  Object.fromEntries(subject.objectives.filter((objective) => levels[objective.id] !== undefined).map((objective) => [objective.id, levels[objective.id]!]));
