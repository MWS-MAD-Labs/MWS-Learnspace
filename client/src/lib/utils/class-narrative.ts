import { HOMEROOM_PARTS, NARRATIVE_LEVELS, NarrativeKind, NarrativePart, NarrativeProblem, PERIOD_PARTS, SUBJECT_PARTS, isPeriodKind } from "#lib/constants/class-narrative.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { SCHOOL_TIME_ZONE } from "#lib/constants/attendance.ts";
import { formatSchoolDateTime } from "#lib/utils/school-date.ts";
import type { NarrativeReview, NarrativeSubject } from "#lib/validation/class-narrative.ts";
import type { NarrativeSaveBody } from "#lib/api/class-narrative-api.ts";

export type GroupDraft = { level: number; is_rest: boolean; student_ids: string[]; texts: Record<NarrativePart, string> };
export type ObjectiveRow = { id: string; text: string };
export type SubjectDraft = { focus: string; objectives: ObjectiveRow[]; groups: GroupDraft[] };
export type StudentRow = { id: string; full_name: string };

const emptyTexts = (): Record<NarrativePart, string> => ({
  [NarrativePart.ACCOMPLISHMENTS]: "",
  [NarrativePart.AREAS_OF_GROWTH]: "",
  [NarrativePart.GOALS_NEXT_MONTH]: "",
  [NarrativePart.CLASSROOM_SUPPORT]: "",
  [NarrativePart.PARENTAL_SUPPORT]: "",
  [NarrativePart.CLOSING]: "",
});

// The parts a subject writes. In the monthly report all of them for a subject the homeroom teacher holds and only the accomplishments for the others; in the
// Mid Semester and Semester reports every activity has the five texts.
export const partsOf = (subject: Pick<NarrativeSubject, "homeroom_held">, kind: NarrativeKind = NarrativeKind.MONTHLY): readonly NarrativePart[] => (isPeriodKind(kind) ? PERIOD_PARTS : subject.homeroom_held ? HOMEROOM_PARTS : SUBJECT_PARTS);

// The kind the address names, the monthly report when it names none.
export const readKind = (value: string | null): NarrativeKind => Object.values(NarrativeKind).find((kind) => kind === value) ?? NarrativeKind.MONTHLY;

export const partMax = (part: NarrativePart) => (part === NarrativePart.CLOSING ? LIMITS.REPORT_CLOSING_MAX : LIMITS.REPORT_TEXT_MAX);

export function draftOf(subject: NarrativeSubject): SubjectDraft {
  return {
    focus: subject.focus,
    objectives: subject.objectives.map((row) => ({ ...row })),
    groups: subject.groups.map((group) => ({ level: group.level, is_rest: group.is_rest, student_ids: [...group.student_ids], texts: { ...emptyTexts(), ...group.texts } })),
  };
}

// What is sent: a part with no words is left out, and the words are trimmed.
export function requestOf(draft: SubjectDraft, version: number): NarrativeSaveBody {
  return {
    expected_version: version,
    focus: draft.focus.trim(),
    objectives: draft.objectives.filter((row) => row.text.trim() !== "").map((row) => ({ id: row.id, text: row.text.trim() })),
    groups: draft.groups.map((group) => ({
      level: group.level,
      is_rest: group.is_rest,
      student_ids: group.is_rest ? [] : group.student_ids,
      texts: Object.fromEntries(Object.entries(group.texts).filter(([, text]) => text.trim() !== "").map(([part, text]) => [part, text.trim()])),
    })),
  };
}

// What the server would refuse, told before it is sent.
export function problemsOf(draft: SubjectDraft): NarrativeProblem[] {
  const found = new Set<NarrativeProblem>();
  const levels = draft.groups.map((group) => group.level);
  if (new Set(levels).size !== levels.length) found.add(NarrativeProblem.LEVEL_REPEATED);
  if (draft.groups.filter((group) => group.is_rest).length > 1) found.add(NarrativeProblem.REST_REPEATED);
  if (draft.groups.some((group) => !group.is_rest && group.student_ids.length === 0)) found.add(NarrativeProblem.GROUP_WITHOUT_STUDENTS);
  const named = draft.groups.flatMap((group) => (group.is_rest ? [] : group.student_ids));
  if (new Set(named).size !== named.length) found.add(NarrativeProblem.STUDENT_REPEATED);
  const long = draft.groups.some((group) => Object.entries(group.texts).some(([part, text]) => text.trim().length > partMax(part as NarrativePart)));
  const longObjective = draft.objectives.some((row) => row.text.trim().length > LIMITS.REPORT_OBJECTIVE_MAX);
  if (long || longObjective || draft.focus.trim().length > LIMITS.REPORT_FOCUS_MAX) found.add(NarrativeProblem.TOO_LONG);
  return [...found];
}

// The group a student is in for the subject: the one that names them, else the group of the rest, else none.
export function groupOf(draft: SubjectDraft, studentId: string): GroupDraft | null {
  return draft.groups.find((group) => !group.is_rest && group.student_ids.includes(studentId)) ?? draft.groups.find((group) => group.is_rest) ?? null;
}

// Students no group reaches: named in none, and no group of the rest to take them.
export function leftOut(draft: SubjectDraft, students: readonly StudentRow[]): StudentRow[] {
  return students.filter((student) => groupOf(draft, student.id) === null);
}

// The next level a group may take, none when the three are used.
export function nextLevel(draft: SubjectDraft): number | null {
  return NARRATIVE_LEVELS.find((level) => !draft.groups.some((group) => group.level === level)) ?? null;
}

// The levels no group has yet, for the buttons that add one.
export const freeLevels = (draft: SubjectDraft): number[] => NARRATIVE_LEVELS.filter((level) => !draft.groups.some((group) => group.level === level));

// The students a group may still take: those named in no other group.
export const availableFor = (draft: SubjectDraft, level: number, students: readonly StudentRow[]): StudentRow[] =>
  students.filter((student) => !draft.groups.some((group) => group.level !== level && !group.is_rest && group.student_ids.includes(student.id)));

// How many students fall into the group of the rest: those named in no group.
export const restCount = (draft: SubjectDraft, students: readonly StudentRow[]): number =>
  students.filter((student) => !draft.groups.some((group) => !group.is_rest && group.student_ids.includes(student.id))).length;

export function addGroup(draft: SubjectDraft, wanted?: number): SubjectDraft {
  const level = wanted ?? nextLevel(draft);
  if (level === null || draft.groups.some((group) => group.level === level)) return draft;
  return { ...draft, groups: [...draft.groups, { level, is_rest: false, student_ids: [], texts: emptyTexts() }].sort((a, b) => a.level - b.level) };
}

export const removeGroup = (draft: SubjectDraft, level: number): SubjectDraft => ({ ...draft, groups: draft.groups.filter((group) => group.level !== level) });

// A student in a group leaves the group they were in, so they are in one place.
export function toggleStudent(draft: SubjectDraft, level: number, studentId: string, on: boolean): SubjectDraft {
  return {
    ...draft,
    groups: draft.groups.map((group) => {
      const others = group.student_ids.filter((id) => id !== studentId);
      return group.level === level ? { ...group, student_ids: on ? [...others, studentId] : others } : on ? { ...group, student_ids: others } : group;
    }),
  };
}

// The students of a group are set at once; each leaves any other group, so a student is in one place.
export const setStudents = (draft: SubjectDraft, level: number, ids: readonly string[]): SubjectDraft => ({
  ...draft,
  groups: draft.groups.map((group) => (group.level === level ? { ...group, student_ids: [...ids] } : { ...group, student_ids: group.student_ids.filter((id) => !ids.includes(id)) })),
});

// One group holds the rest; naming another as the rest hands it over.
export const setRest = (draft: SubjectDraft, level: number, on: boolean): SubjectDraft => ({
  ...draft,
  groups: draft.groups.map((group) => (group.level === level ? { ...group, is_rest: on, student_ids: on ? [] : group.student_ids } : on ? { ...group, is_rest: false } : group)),
});

export const setLevel = (draft: SubjectDraft, from: number, to: number): SubjectDraft => ({
  ...draft,
  groups: draft.groups.map((group) => (group.level === from ? { ...group, level: to } : group)).sort((a, b) => a.level - b.level),
});

export const setText = (draft: SubjectDraft, level: number, part: NarrativePart, text: string): SubjectDraft => ({
  ...draft,
  groups: draft.groups.map((group) => (group.level === level ? { ...group, texts: { ...group.texts, [part]: text } } : group)),
});

// The months to pick from: some before the one looked at and some after, so the next month can be started.
export function narrativeMonths(month: string, before = 6, after = 5): string[] {
  const [year, number] = month.split("-").map(Number) as [number, number];
  return Array.from({ length: before + after + 1 }, (_, index) => {
    const date = new Date(Date.UTC(year, number - 1 - before + index, 1));
    return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
  });
}

const DECISION_LABEL: Record<string, string> = { SUBMITTED: "Sent to Editor", APPROVED: "Approved", REVISION_REQUESTED: "Revision Requested", EDIT_REVISION_REQUESTED: "Student Edit Sent Back" };

export function narrativeTrail(reviews: readonly NarrativeReview[]) {
  return reviews.map((entry, index) => ({
    key: `${entry.created_at}-${index}`,
    what: DECISION_LABEL[entry.decision] ?? entry.decision,
    who: entry.actor_name,
    when: formatSchoolDateTime(entry.created_at, SCHOOL_TIME_ZONE),
    comment: entry.comment,
  }));
}
