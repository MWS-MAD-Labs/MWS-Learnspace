import { ClassNarrativeText, PREVIEW_KEY, SUMMARY_KEY } from "#lib/constants/class-narrative.ts";
import { BadgeTone } from "#lib/constants/ui.ts";
import type { SelectOption } from "#lib/utils/select.ts";
import type { ClassNarrative } from "#lib/validation/class-narrative.ts";

// One page of the narrative: the homeroom summary (under SUMMARY_KEY) or a subject. The page shows one at a time.
// `preview` is the section that reads the learning focus as one text: it has no writer and no status.
export type NarrativeSection = { key: string; label: string; own: boolean; done: boolean; started: boolean; writer: string; preview?: boolean };

// The first writer by name, and how many more there are.
const writerOf = (writers: readonly { name: string }[]) => (writers.length === 0 ? "" : writers.length === 1 ? writers[0]!.name : `${writers[0]!.name} +${writers.length - 1}`);

export const sectionsOf = (narrative: ClassNarrative): NarrativeSection[] => [
  ...(narrative.summary ? [{ key: SUMMARY_KEY, label: ClassNarrativeText.SUMMARY_TITLE, own: narrative.summary.can_write, done: narrative.summary.done, started: narrative.summary.version > 0, writer: writerOf(narrative.summary.writers) }] : []),
  ...narrative.subjects.map((subject) => ({ key: subject.subject_id, label: subject.subject_name, own: subject.can_write || subject.can_reopen, done: subject.done, started: subject.version > 0, writer: writerOf(subject.writers) })),
  // Only who sees every subject reads the whole focus of a month.
  ...(narrative.summary && narrative.sees_all ? [{ key: PREVIEW_KEY, label: ClassNarrativeText.PREVIEW, own: false, done: false, started: false, writer: "", preview: true }] : []),
];

// Where a section stands, the same word and dot in the list and in the picker.
export const sectionStatus = (row: NarrativeSection): { label: string; tone: BadgeTone } | null =>
  row.preview ? null : row.done ? { label: ClassNarrativeText.DONE, tone: BadgeTone.SUCCESS } : row.started ? { label: ClassNarrativeText.IN_PROGRESS, tone: BadgeTone.WARNING } : { label: ClassNarrativeText.NOT_STARTED, tone: BadgeTone.NEUTRAL };

// The section asked for, else the first one the person still has to write, else the first they write, else the first.
export function pickSection(sections: readonly NarrativeSection[], wanted: string | null): string {
  if (wanted !== null && sections.some((row) => row.key === wanted)) return wanted;
  return (sections.find((row) => row.own && !row.done) ?? sections.find((row) => row.own) ?? sections[0])?.key ?? "";
}

export function neighbours(sections: readonly NarrativeSection[], key: string): { previous: string | null; next: string | null } {
  const at = sections.findIndex((row) => row.key === key);
  return { previous: at > 0 ? sections[at - 1]!.key : null, next: at >= 0 && at < sections.length - 1 ? sections[at + 1]!.key : null };
}

// The list and the picker are only for more than one section.
export const showsSections = (sections: readonly NarrativeSection[]) => sections.length > 1;

const SELECT_TONE: Record<BadgeTone, SelectOption["tone"]> = { [BadgeTone.SUCCESS]: "success", [BadgeTone.WARNING]: "warning", [BadgeTone.NEUTRAL]: "neutral", [BadgeTone.PRIMARY]: "neutral", [BadgeTone.INFO]: "info", [BadgeTone.DANGER]: "danger", [BadgeTone.ACCENT]: "neutral" };

export const sectionOptions = (sections: readonly NarrativeSection[]): SelectOption[] =>
  sections.map((row) => {
    const status = sectionStatus(row);
    return status ? { value: row.key, label: row.label, tone: SELECT_TONE[status.tone], hint: status.label } : { value: row.key, label: row.label };
  });

// The level shown among the groups of a draft: the one chosen if it is there, else the lowest.
export function pickLevel(levels: readonly number[], chosen: number | null): number | null {
  if (chosen !== null && levels.includes(chosen)) return chosen;
  return levels.length === 0 ? null : Math.min(...levels);
}

// The words about the student are for the texts written for groups: the homeroom summary, and every subject of a Mid Semester or Semester report.
export const showsWords = (key: string, period: boolean, canWrite: boolean) => canWrite && (key === SUMMARY_KEY || period);
