import { ClassNarrativeText, EDITS_KEY, NARRATIVE_LEVEL_HINT, NARRATIVE_LEVELS, SUMMARY_KEY, type NarrativePart } from "#lib/constants/class-narrative.ts";
import { BadgeTone } from "#lib/constants/ui.ts";
import type { SelectOption } from "#lib/utils/select.ts";
import type { ClassNarrative } from "#lib/validation/class-narrative.ts";
import { restCount, type StudentRow, type SubjectDraft } from "#lib/utils/class-narrative.ts";
import { NARRATIVE_TOKEN_GROUPS, NarrativeToken, fillTokens } from "#lib/utils/iep-narrative-tokens.ts";

// One page of the narrative: a page of the homeroom summary or a subject. The page shows one at a time. `group` heads the pages that belong
// together in the list (the homeroom summary), `count` is how many students a level holds. `plain` has no status (Student Edits).
export type NarrativeSection = { key: string; label: string; own: boolean; done: boolean; started: boolean; writer: string; group?: string; count?: number; hint?: string; plain?: boolean; unused?: boolean };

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
  // Keep every level visible even before students are assigned. The level page is
  // where the homeroom writer chooses students and enters the report parts.
  const levels = NARRATIVE_LEVELS.map((level) => pages.levels.find((row) => row.level === level) ?? { level, count: 0, started: false });
  // Writers need empty level pages to assign students and start writing. Readers and reviewers only see levels that actually have narrative text.
  const visibleLevels = summary.can_write ? levels : levels.filter((row) => row.started);
  return [
    { ...base, key: SUMMARY_KEY, label: ClassNarrativeText.FOCUS, started: pages.focus.trim() !== "", writer: writerOf(summary.writers) },
    ...visibleLevels.sort((a, b) => b.level - a.level).map((row) => ({ ...base, key: summaryLevelKey(row.level), label: `${ClassNarrativeText.LEVEL} ${row.level}`, hint: NARRATIVE_LEVEL_HINT[row.level], started: row.started, count: row.count })),
  ];
}

// `edits` is how many parts are written for one student; given, the page of Student Edits comes last.
export const sectionsOf = (narrative: ClassNarrative, pages: SummaryPages = { focus: narrative.summary?.focus_general ?? "", levels: [] }, edits?: number): NarrativeSection[] => [
  ...summarySections(narrative, pages),
  ...narrative.subjects.map((subject) => ({ key: subject.subject_id, label: subject.subject_name, own: subject.can_write || subject.can_reopen, done: subject.done, started: subject.version > 0, writer: writerOf(subject.writers) })),
  ...(edits === undefined ? [] : [{ key: EDITS_KEY, label: ClassNarrativeText.EDITS_TITLE, own: false, done: false, started: edits > 0, writer: "", group: ClassNarrativeText.EDITS_GROUP, count: edits, plain: true }]),
];

// Where a section stands, the same word and dot in the list and in the picker.
export const sectionStatus = (row: NarrativeSection): { label: string; tone: BadgeTone } =>
  row.plain ? { label: "", tone: BadgeTone.NEUTRAL } : row.unused ? { label: ClassNarrativeText.NOT_USED, tone: BadgeTone.NEUTRAL } : row.done ? { label: ClassNarrativeText.DONE, tone: BadgeTone.SUCCESS } : row.started ? { label: ClassNarrativeText.IN_PROGRESS, tone: BadgeTone.WARNING } : { label: ClassNarrativeText.NOT_STARTED, tone: BadgeTone.NEUTRAL };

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
  levels: NARRATIVE_LEVELS.map((level) => draft.groups.find((group) => group.level === level)).map((group, index) => ({
    level: NARRATIVE_LEVELS[index]!,
    count: group ? (group.is_rest ? restCount(draft, students) : group.student_ids.length) : 0,
    started: group ? Object.values(group.texts).some((text) => text.trim() !== "") : false,
  })),
});

// The month's learning focus names a subject when a paragraph starts with it ("In Mathematics, ..."), or the name is anywhere in the text.
export const mentionedSubjects = (text: string, names: readonly string[]) => names.map((name) => ({ name, mentioned: text.toLowerCase().includes(name.toLowerCase()) }));

// A text of a level as it reads for one student: #N (the short name) and the name tokens are put in.
export const previewText = (text: string, name: string, nick = name) => fillTokens(text.replace(/#N/g, nick), { [NarrativeToken.STUDENT_NAME]: name, [NarrativeToken.NICK_NAME]: nick });

// A text cut where its tokens are, for the reader that marks them: each piece is plain text, or a token with the name of what it becomes.
const TOKEN_LABEL = new Map<string, string>(NARRATIVE_TOKEN_GROUPS.flatMap((group) => group.tokens.map((item) => [item.token, item.label] as const)));
export function tokenPieces(text: string): { text: string; token?: string }[] {
  const pieces: { text: string; token?: string }[] = [];
  let last = 0;
  for (const match of text.matchAll(/#N|\{[a-z_]+(?::[^}]+)?\}/g)) {
    const label = match[0] === "#N" ? TOKEN_LABEL.get(NarrativeToken.NICK_NAME) : (TOKEN_LABEL.get(match[0]) ?? (match[0].startsWith("{subject_teacher:") ? match[0].slice(17, -1) : undefined));
    if (!label) continue;
    if (match.index > last) pieces.push({ text: text.slice(last, match.index) });
    pieces.push({ text: label, token: match[0] });
    last = match.index + match[0].length;
  }
  if (last < text.length) pieces.push({ text: text.slice(last) });
  return pieces;
}

// The status beside the title of a section: Done once marked, Writing before.
export const unitStatus = (unit: { done: boolean }) => (unit.done ? { label: ClassNarrativeText.DONE, tone: BadgeTone.SUCCESS } : { label: ClassNarrativeText.WRITING, tone: BadgeTone.WARNING });

// The paragraphs of a text, split at blank lines.
export const paragraphsOf = (text: string) => text.split(/\n\s*\n/).map((part) => part.trim()).filter(Boolean);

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

// The review (progress, what happens next, the trail) sits in the panel beside the summary for everyone, and beside a subject of a month its viewer only
// reads. Elsewhere it stays under the page, where a writer's grid needs the width.
export function reviewBeside(narrative: ClassNarrative, key: string, period: boolean): boolean {
  if (isSummaryKey(key)) return narrative.summary !== null;
  if (key === EDITS_KEY) return narrative.summary === null || readsOnly(narrative.summary);
  const subject = narrative.subjects.find((row) => row.subject_id === key);
  return !period && subject !== undefined && readsOnly(subject);
}
