import { ClassNarrativeText, NARRATIVE_LEVEL_HINT, SUMMARY_KEY, type NarrativePart } from "#lib/constants/class-narrative.ts";
import { BadgeTone } from "#lib/constants/ui.ts";
import type { SelectOption } from "#lib/utils/select.ts";
import type { ClassNarrative } from "#lib/validation/class-narrative.ts";
import { restCount, type StudentRow, type SubjectDraft } from "#lib/utils/class-narrative.ts";

// One page of the narrative: a page of the homeroom summary or a subject. The page shows one at a time. `group` heads the pages that belong
// together in the list (the homeroom summary), `count` is how many students a level holds.
export type NarrativeSection = { key: string; label: string; own: boolean; done: boolean; started: boolean; writer: string; group?: string; count?: number; hint?: string };

// The homeroom summary is written page by page: its learning focus under SUMMARY_KEY, then a page for each level, under "summary:<level>".
export const summaryLevelKey = (level: number) => `${SUMMARY_KEY}:${level}`;
export function levelOfSummaryKey(key: string): number | null {
  const [head, level] = key.split(":");
  return head === SUMMARY_KEY && level !== undefined && /^\d+$/.test(level) ? Number(level) : null;
}
export const isSummaryKey = (key: string) => key === SUMMARY_KEY || levelOfSummaryKey(key) !== null;

// What the draft of the summary holds for its pages: the focus, and each level with how many students it takes and whether anything is written.
export type SummaryPages = { focus: string; levels: { level: number; count: number; started: boolean }[] };

// The first writer by name, and how many more there are.
const writerOf = (writers: readonly { name: string }[]) => (writers.length === 0 ? "" : writers.length === 1 ? writers[0]!.name : `${writers[0]!.name} +${writers.length - 1}`);

export function summarySections(narrative: ClassNarrative, pages: SummaryPages): NarrativeSection[] {
  const summary = narrative.summary;
  if (!summary) return [];
  const base = { own: summary.can_write, done: summary.done, writer: "", group: ClassNarrativeText.SUMMARY_TITLE };
  return [
    { ...base, key: SUMMARY_KEY, label: ClassNarrativeText.FOCUS, started: pages.focus.trim() !== "", writer: writerOf(summary.writers) },
    ...[...pages.levels].sort((a, b) => b.level - a.level).map((row) => ({ ...base, key: summaryLevelKey(row.level), label: `${ClassNarrativeText.LEVEL} ${row.level}`, hint: NARRATIVE_LEVEL_HINT[row.level], started: row.started, count: row.count })),
  ];
}

export const sectionsOf = (narrative: ClassNarrative, pages: SummaryPages = { focus: narrative.summary?.focus_general ?? "", levels: [] }): NarrativeSection[] => [
  ...summarySections(narrative, pages),
  ...narrative.subjects.map((subject) => ({ key: subject.subject_id, label: subject.subject_name, own: subject.can_write || subject.can_reopen, done: subject.done, started: subject.version > 0, writer: writerOf(subject.writers) })),
];

// Where a section stands, the same word and dot in the list and in the picker.
export const sectionStatus = (row: NarrativeSection): { label: string; tone: BadgeTone } =>
  row.done ? { label: ClassNarrativeText.DONE, tone: BadgeTone.SUCCESS } : row.started ? { label: ClassNarrativeText.IN_PROGRESS, tone: BadgeTone.WARNING } : { label: ClassNarrativeText.NOT_STARTED, tone: BadgeTone.NEUTRAL };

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
    return { value: row.key, label: row.label, tone: SELECT_TONE[status.tone], hint: status.label };
  });

// The level shown among the groups of a draft: the one chosen if it is there, else the lowest.
export function pickLevel(levels: readonly number[], chosen: number | null): number | null {
  if (chosen !== null && levels.includes(chosen)) return chosen;
  return levels.length === 0 ? null : Math.min(...levels);
}

// The words about the student are for the texts written for groups: the levels of the homeroom summary, and every subject of a Mid Semester or Semester report.
export const showsWords = (key: string, period: boolean, canWrite: boolean) => canWrite && (levelOfSummaryKey(key) !== null || period);

// The pages of the summary as the draft holds them now, so a level added before Save already has its page.
export const summaryPagesOf = (draft: SubjectDraft, students: readonly StudentRow[]): SummaryPages => ({
  focus: draft.focus,
  levels: draft.groups.map((group) => ({ level: group.level, count: group.is_rest ? restCount(draft, students) : group.student_ids.length, started: Object.values(group.texts).some((text) => text.trim() !== "") })),
});

// The month's learning focus names a subject when a paragraph starts with it ("In Mathematics, ..."), or the name is anywhere in the text.
export const mentionedSubjects = (text: string, names: readonly string[]) => names.map((name) => ({ name, mentioned: text.toLowerCase().includes(name.toLowerCase()) }));

// A text of a level as it reads for one student: #N, the name of the student, is put in.
export const previewText = (text: string, name: string) => text.replace(/#N/g, name);

// The part after this one in the tabs of a level, null after the last (Next then goes to the next page).
export function nextPart<T>(parts: readonly T[], part: T): T | null {
  const at = parts.indexOf(part);
  return at >= 0 && at < parts.length - 1 ? parts[at + 1]! : null;
}

// Someone who neither writes nor may reopen a section reads it: the panel beside it then shows the review, not the tools of the writer.
export const readsOnly = (unit: { can_write: boolean; can_reopen: boolean }) => !unit.can_write && !unit.can_reopen;

// The levels of the summary for who reads it: how many students each holds and how many of its parts are written, from the highest level.
export const summaryLevelRows = (draft: SubjectDraft, students: readonly StudentRow[], parts: readonly NarrativePart[]) =>
  [...draft.groups].sort((a, b) => b.level - a.level).map((group) => ({
    level: group.level,
    count: group.is_rest ? restCount(draft, students) : group.student_ids.length,
    written: parts.filter((part) => group.texts[part].trim() !== "").length,
    total: parts.length,
  }));

// The review (what happens next, the trail) sits in the panel beside a sheet its viewer only reads: the summary, or a subject of a month. Elsewhere it
// stays under the page.
export function reviewBeside(narrative: ClassNarrative, key: string, period: boolean): boolean {
  if (isSummaryKey(key)) return narrative.summary !== null && readsOnly(narrative.summary);
  const subject = narrative.subjects.find((row) => row.subject_id === key);
  return !period && subject !== undefined && readsOnly(subject);
}
