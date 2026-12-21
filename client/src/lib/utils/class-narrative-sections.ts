import { ClassNarrativeText, EDITS_KEY, NarrativeKind, PHOTOS_KEY, eventKey, eventOfKey, SUMMARY_KEY, SUMMARY_LEVELS_KEY, type NarrativePart } from "#lib/constants/class-narrative.ts";
import { BadgeTone } from "#lib/constants/ui.ts";
import type { SelectOption } from "#lib/utils/select.ts";
import type { ClassNarrative } from "#lib/validation/class-narrative.ts";
import { levelName, restCount, type StudentRow, type SubjectDraft } from "#lib/utils/class-narrative.ts";
import { NARRATIVE_TOKEN_GROUPS, NarrativeToken, fillTokens } from "#lib/utils/iep-narrative-tokens.ts";

// One page of the narrative: a page of the homeroom summary or a subject. The page shows one at a time. `group` heads the pages that belong
// together in the list (the homeroom summary), `count` is how many students a level holds. `plain` has no status (Student Edits).
export type NarrativeSection = { key: string; label: string; own: boolean; done: boolean; started: boolean; writer: string; group?: string; count?: number; hint?: string; plain?: boolean; unused?: boolean; missing?: string; parent?: string; children?: number };

// The homeroom summary is written page by page: its learning focus under SUMMARY_KEY, then a page for each level, under "summary:<level>".
export const summaryLevelKey = (level: number) => `${SUMMARY_KEY}:${level}`;
export function levelOfSummaryKey(key: string): number | null {
  const [head, level] = key.split(":");
  return head === SUMMARY_KEY && level !== undefined && /^\d+$/.test(level) ? Number(level) : null;
}
export const isSummaryKey = (key: string) => key === SUMMARY_KEY || key === SUMMARY_LEVELS_KEY || levelOfSummaryKey(key) !== null;

// A subject of a Mid Semester or Semester report is written the same way: its Subject Summary under its id, then a page for each level, under "<id>:<level>".
export const levelKey = (unitKey: string, level: number) => `${unitKey}:${level}`;
export function sectionUnit(key: string): { unit: string; level: number | null } {
  const [unit, level] = key.split(":");
  return { unit: unit ?? "", level: level !== undefined && /^\d+$/.test(level) ? Number(level) : null };
}

// What the draft of the summary holds for its pages: the focus, and each level with how many students it takes and whether anything is written.
export type SummaryPages = { focus: string; levels: { level: number; count: number; started: boolean }[] };

// The first writer by name, and how many more there are.
const writerOf = (writers: readonly { name: string }[]) => (writers.length === 0 ? "" : writers.length === 1 ? writers[0]!.name : `${writers[0]!.name} +${writers.length - 1}`);

export function summarySections(narrative: ClassNarrative, pages: SummaryPages): NarrativeSection[] {
  const summary = narrative.summary;
  if (!summary) return [];
  const base = { own: summary.can_write, done: summary.done, writer: "", group: ClassNarrativeText.SUMMARY_TITLE };
  const focus = { ...base, key: SUMMARY_KEY, label: ClassNarrativeText.FOCUS, done: summary.focus_done ?? summary.done, started: pages.focus.trim() !== "", writer: writerOf(summary.writers) };
  if (summary.levels_done !== undefined) {
    return [focus, {
      ...base, key: SUMMARY_LEVELS_KEY, label: ClassNarrativeText.LEVELS,
      own: summary.can_write || summary.levels_can_reopen === true, done: summary.levels_done,
      started: pages.levels.some((level) => level.started || level.count > 0),
    }];
  }
  return [
    focus,
    ...levelSections(base, SUMMARY_KEY, narrative.scale, pages, summary.can_write),
  ];
}

// The level pages of a unit, from the highest. Every level is kept for who writes it, to choose students and start writing; who reads it sees only the
// levels with words.
function levelSections(base: Omit<NarrativeSection, "key" | "label" | "started">, unitKey: string, scale: readonly string[], pages: SummaryPages, canWrite: boolean): NarrativeSection[] {
  const levels = scale.map((_, index) => pages.levels.find((row) => row.level === index + 1) ?? { level: index + 1, count: 0, started: false });
  const visible = canWrite ? levels : levels.filter((row) => row.started);
  return visible.sort((a, b) => b.level - a.level).map((row) => ({ ...base, key: levelKey(unitKey, row.level), label: levelName(scale, row.level), hint: scale[row.level - 1], started: row.started, count: row.count }));
}

// A subject of a Mid Semester or Semester report: its Subject Summary, then its levels, under the name of the subject.
function periodSubjectSections(narrative: ClassNarrative, subject: ClassNarrative["subjects"][number], pages: SummaryPages): NarrativeSection[] {
  const base = { own: subject.can_write || subject.can_reopen, done: subject.done, writer: "", group: subject.subject_name };
  const levels = levelSections({ ...base, parent: subject.subject_id }, subject.subject_id, narrative.scale, pages, subject.can_write);
  return [{ ...base, key: subject.subject_id, label: ClassNarrativeText.SUBJECT_SUMMARY, started: pages.focus.trim() !== "", writer: writerOf(subject.writers), ...(levels.length > 0 ? { children: levels.length } : {}) }, ...levels];
}

// `edits` is how many parts are written for one student; given, the page of Student Edits comes last. `subjectPages`: given for a Mid Semester or
// Semester narrative, whose subjects are written page by page.
// `photos`: whether every student has the photos the report needs; the Photos section is listed after Excellence when given.
export const sectionsOf = (narrative: ClassNarrative, pages: SummaryPages = { focus: narrative.summary?.focus_general ?? "", levels: [] }, edits?: number, subjectPages?: Record<string, SummaryPages>, photos?: { done: boolean; started: boolean }, kind: NarrativeKind = NarrativeKind.MONTHLY): NarrativeSection[] => [
  ...summarySections(narrative, pages),
  ...narrative.subjects.flatMap((subject) => {
    const own = subjectPages?.[subject.subject_id];
    if (own) return periodSubjectSections(narrative, subject, own);
    return [{ key: subject.subject_id, label: subject.subject_name, own: subject.can_write || subject.can_reopen, done: subject.done, started: subject.version > 0, writer: writerOf(subject.writers) }];
  }),
  ...narrative.events.map((event) => ({ key: eventKey(event.id), label: event.title, own: event.can_write || event.can_reopen, done: event.done, started: event.text.trim() !== "", writer: "", group: ClassNarrativeText.EXCELLENCE })),
  ...(photos === undefined ? [] : [{ key: PHOTOS_KEY, label: kind === NarrativeKind.MONTHLY ? ClassNarrativeText.MONTHLY_PHOTOS_TITLE : ClassNarrativeText.PHOTOS_TITLE, own: narrative.summary !== null || narrative.can_add_event, done: photos.done, started: photos.started, writer: "", group: kind === NarrativeKind.MONTHLY ? ClassNarrativeText.MONTHLY_PHOTOS_TITLE : ClassNarrativeText.PHOTOS_TITLE }]),
  ...(edits === undefined ? [] : [{ key: EDITS_KEY, label: ClassNarrativeText.EDITS_TITLE, own: false, done: false, started: edits > 0, writer: "", group: ClassNarrativeText.EDITS_GROUP, count: edits, plain: true }]),
];

// The Excellence group of a Mid Semester or Semester narrative, after the subjects: kept in the list while it has no event yet for who may add one.
export const showsExcellence = (narrative: ClassNarrative) => narrative.can_add_event || narrative.events.length > 0;

// The rows of the list: the levels of a subject only while it is opened, or while one of them is the page open. Previous and Next go through them all.
export const visibleSections = (sections: readonly NarrativeSection[], expanded: ReadonlySet<string>, active: string): NarrativeSection[] => {
  const openParent = sections.find((row) => row.key === active)?.parent;
  return sections.filter((row) => row.parent === undefined || expanded.has(row.parent) || row.parent === openParent);
};

// Where a section stands, the same word and dot in the list and in the picker.
export const sectionStatus = (row: NarrativeSection): { label: string; tone: BadgeTone } =>
  row.missing ? { label: row.missing, tone: BadgeTone.DANGER } : row.plain ? { label: "", tone: BadgeTone.NEUTRAL } : row.unused ? { label: ClassNarrativeText.NOT_USED, tone: BadgeTone.NEUTRAL } : row.done ? { label: ClassNarrativeText.DONE, tone: BadgeTone.SUCCESS } : row.started ? { label: ClassNarrativeText.IN_PROGRESS, tone: BadgeTone.WARNING } : { label: ClassNarrativeText.NOT_STARTED, tone: BadgeTone.NEUTRAL };

// The section asked for, else the first one the person still has to write, else the first they write, else the first.
export function pickSection(sections: readonly NarrativeSection[], wanted: string | null): string {
  if (wanted !== null && sections.some((row) => row.key === wanted)) return wanted;
  if (wanted !== null && levelOfSummaryKey(wanted) !== null && sections.some((row) => row.key === SUMMARY_LEVELS_KEY)) return SUMMARY_LEVELS_KEY;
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

// The pages of every subject of a Mid Semester or Semester narrative, as their drafts hold them now.
export const subjectPagesOf = (narrative: ClassNarrative, draft: (subjectId: string) => SubjectDraft, students: readonly StudentRow[]): Record<string, SummaryPages> =>
  Object.fromEntries(narrative.subjects.map((subject) => [subject.subject_id, summaryPagesOf(draft(subject.subject_id), students)]));

// The pages of the summary as the draft holds them now, so a level added before Save already has its page.
export const summaryPagesOf = (draft: SubjectDraft, students: readonly StudentRow[]): SummaryPages => ({
  focus: draft.focus,
  levels: draft.groups.map((group) => ({
    level: group.level,
    count: group.is_rest ? restCount(draft, students) : group.student_ids.length,
    started: Object.values(group.texts).some((text) => text.trim() !== ""),
  })),
});

export function homeroomLevelTabs(draft: SubjectDraft, students: readonly StudentRow[], scale: readonly string[], canWrite: boolean) {
  const pages = summaryPagesOf(draft, students);
  return levelSections({ own: canWrite, done: false, writer: "" }, SUMMARY_KEY, scale, pages, canWrite)
    .map((row) => ({ value: row.key, label: row.label, count: row.count, panelId: "narrative-summary-level-panel" }));
}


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

// The review (progress, what happens next, the trail) sits in the panel beside every page, as in the monthly narrative.
export function reviewBeside(narrative: ClassNarrative, key: string): boolean {
  if (isSummaryKey(key)) return narrative.summary !== null;
  if (key === EDITS_KEY) return true;
  if (key === PHOTOS_KEY) return true;
  if (eventOfKey(key) !== null) return true;
  return narrative.subjects.some((row) => row.subject_id === sectionUnit(key).unit);
}
