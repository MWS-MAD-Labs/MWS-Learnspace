import { classUnknownTokens } from "#lib/utils/class-report-texts.ts";
import { FinalCheckKey, ReviewBlock, ReviewKind, ReviewPhaseName, ReviewPhaseRole, ClassNarrativeText, SUMMARY_KEY, NARRATIVE_PART_LABEL, NarrativeRevisionStatus, REVIEW_PANEL_TAB_LABEL, ReviewPanelTab, type NarrativeRevisionTarget, NarrativeDoneProblem, NarrativeStepText, DEFAULT_SCALE, NARRATIVE_LEVEL_NAME, NarrativeKind, NarrativePart, NarrativeProblem, NarrativeStatus, PERIOD_PARTS, ReviewChainText, SUMMARY_PARTS, isPeriodKind } from "#lib/constants/class-narrative.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { RELIGION_LABEL, Religion, religionLabel } from "#lib/constants/religion.ts";
import { MidPhotoSection } from "#lib/constants/class-report.ts";
import { REPORT_PHOTOS_ID } from "#lib/utils/class-report.ts";
import { midEventSectionId, midSectionId } from "#lib/utils/mid-report.ts";
import { SCHOOL_TIME_ZONE } from "#lib/constants/attendance.ts";
import { IepDeliveryText } from "#lib/constants/copy.ts";
import { BadgeTone, StepState } from "#lib/constants/ui.ts";
import type { TrackStep } from "#lib/utils/delivery-track.ts";
import { formatSchoolDateTime, shortDateLabel, todayIn } from "#lib/utils/school-date.ts";
import type { ClassNarrative, NarrativeReview, NarrativeSubject, NarrativeSummary } from "#lib/validation/class-narrative.ts";
import type { NarrativeSaveBody } from "#lib/api/class-narrative-api.ts";

export type GroupDraft = { level: number; is_rest: boolean; student_ids: string[]; texts: Record<NarrativePart, string> };
// `levels` is the level of each student at the objective, by student; a student with no entry has none yet.
// `religion` is set on an objective of a subject written per religion: it assesses only the students of that religion.
export type ObjectiveRow = { id: string; text: string; religion?: Religion; levels: Record<string, number> };
export type SubjectDraft = { focus: string; objectives: ObjectiveRow[]; groups: GroupDraft[] };
export type StudentRow = { id: string; full_name: string; religion?: Religion | null; religion_other?: string | null };

// The students an objective assesses: those of its religion, or all for an objective of no religion.
export const assessedBy = <T extends StudentRow>(row: Pick<ObjectiveRow, "religion">, students: readonly T[]): T[] =>
  row.religion ? students.filter((student) => student.religion === row.religion) : [...students];

// The students Central gives no religion.
export const withoutReligion = <T extends StudentRow>(students: readonly T[]): T[] => students.filter((student) => !student.religion);

// The objectives of a subject written per religion that have no religion yet.
export const unsetObjectives = <T extends Pick<ObjectiveRow, "religion">>(objectives: readonly T[]): T[] => objectives.filter((row) => !row.religion);

// The religions an objective can be for, by the names a report gives them.
export const religionOptions = () => Object.values(Religion).map((religion) => ({ value: religion, label: RELIGION_LABEL[religion] }));

// An objective given a religion keeps only the levels of the students of that religion.
export const setObjectiveReligion = (draft: SubjectDraft, objectiveId: string, religion: Religion, students: readonly StudentRow[]): SubjectDraft => ({
  ...draft,
  objectives: draft.objectives.map((row) => {
    if (row.id !== objectiveId) return row;
    const kept = new Set(students.filter((student) => student.religion === religion).map((student) => student.id));
    return { ...row, religion, levels: Object.fromEntries(Object.entries(row.levels).filter(([id]) => kept.has(id))) };
  }),
});

export type ReligionTab = { religion: Religion; label: string; students: number; objectives: number };

// The religions of a subject written per religion: those of the students of the class, and any an objective still has, in the order of the enum.
export function religionTabs(students: readonly StudentRow[], objectives: readonly ObjectiveRow[]): ReligionTab[] {
  const present = new Set([...students.flatMap((student) => (student.religion ? [student.religion] : [])), ...objectives.flatMap((row) => (row.religion ? [row.religion] : []))]);
  return Object.values(Religion)
    .filter((religion) => present.has(religion))
    .map((religion) => ({
      religion,
      label: religionLabel(religion, students.find((student) => student.religion === religion)?.religion_other),
      students: students.filter((student) => student.religion === religion).length,
      objectives: objectives.filter((row) => row.religion === religion).length,
    }));
}

const emptyTexts = (): Record<NarrativePart, string> => ({
  [NarrativePart.HIGHLIGHTS]: "",
  [NarrativePart.ACCOMPLISHMENTS]: "",
  [NarrativePart.AREAS_OF_GROWTH]: "",
  [NarrativePart.GOALS_NEXT_MONTH]: "",
  [NarrativePart.CLASSROOM_SUPPORT]: "",
  [NarrativePart.PARENTAL_SUPPORT]: "",
  [NarrativePart.CLOSING]: "",
});

const emptyGroup = (level: number): GroupDraft => ({ level, is_rest: false, student_ids: [], texts: emptyTexts() });

// The levels of a scale: 1 to the number of names, lowest first.
export const scaleLevels = (scale: readonly string[] = DEFAULT_SCALE): number[] => scale.map((_, index) => index + 1);

// The homeroom summary always has every level of the scale of the unit. Older saved summaries may have fewer groups; the missing levels open as empty drafts.
export const summaryGroups = (groups: NarrativeSubject["groups"], levels: readonly number[] = scaleLevels()): GroupDraft[] =>
  levels.map((level) => groups.find((group) => group.level === level)).map((group, index) => (group ? groupsOf([group])[0]! : emptyGroup(levels[index]!)));

// The parts a subject writes: in the Mid Semester and Semester reports every activity has the five texts; a monthly subject writes none (the levels of its
// objectives instead), and the homeroom summary has its own.
export const partsOf = (kind: NarrativeKind = NarrativeKind.MONTHLY): readonly NarrativePart[] => (isPeriodKind(kind) ? PERIOD_PARTS : []);

// The kind the address names, the monthly report when it names none.
export const readKind = (value: string | null): NarrativeKind => Object.values(NarrativeKind).find((kind) => kind === value) ?? NarrativeKind.MONTHLY;

export const partMax = (part: NarrativePart) => (part === NarrativePart.CLOSING ? LIMITS.REPORT_CLOSING_MAX : LIMITS.REPORT_TEXT_MAX);

// `levels`: given for a Mid Semester or Semester subject, which has a page for every level of the scale, as the homeroom summary has.
export function draftOf(subject: NarrativeSubject, levels?: readonly number[]): SubjectDraft {
  return {
    focus: subject.focus,
    objectives: subject.objectives.map((row) => ({ ...row, levels: { ...(subject.objective_levels[row.id] ?? {}) } })),
    groups: levels ? summaryGroups(subject.groups, levels) : groupsOf(subject.groups),
  };
}

const groupsOf = (groups: NarrativeSubject["groups"]): GroupDraft[] => groups.map((group) => ({ level: group.level, is_rest: group.is_rest, student_ids: [...group.student_ids], texts: { ...emptyTexts(), ...group.texts } }));

// The homeroom summary as a draft: groups with words, and no focus or objectives.
// The draft of the summary keeps the general learning focus in `focus`.
export const draftOfSummary = (summary: NarrativeSummary, levels: readonly number[] = scaleLevels()): SubjectDraft => ({ focus: summary.focus_general, objectives: [], groups: summaryGroups(summary.groups, levels) });

const requestGroups = (draft: SubjectDraft) =>
  draft.groups.map((group) => ({
    level: group.level,
    is_rest: group.is_rest,
    student_ids: group.is_rest ? [] : group.student_ids,
    texts: Object.fromEntries(Object.entries(group.texts).filter(([, text]) => text.trim() !== "").map(([part, text]) => [part, text.trim()])),
  }));

export const summaryRequestOf = (draft: SubjectDraft, version: number) => ({ expected_version: version, focus_general: draft.focus.trim(), groups: requestGroups(draft) });

// What is sent: a part with no words is left out, and the words are trimmed. A level page no student is in yet is not sent.
export function requestOf(draft: SubjectDraft, version: number): NarrativeSaveBody {
  return {
    expected_version: version,
    focus: draft.focus.trim(),
    objectives: draft.objectives.filter((row) => row.text.trim() !== "").map((row) => ({ id: row.id, text: row.text.trim(), ...(row.religion ? { religion: row.religion } : {}), levels: row.levels })),
    groups: requestGroups(draft).filter((group) => group.is_rest || group.student_ids.length > 0),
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

// The next level a group may take, none when every level of the scale is used.
export function nextLevel(draft: SubjectDraft, levels: readonly number[] = scaleLevels()): number | null {
  return levels.find((level) => !draft.groups.some((group) => group.level === level)) ?? null;
}

// The levels no group has yet, for the buttons that add one.
export const freeLevels = (draft: SubjectDraft, levels: readonly number[] = scaleLevels()): number[] => levels.filter((level) => !draft.groups.some((group) => group.level === level));

// The students a group may still take: those named in no other group.
export const availableFor = (draft: SubjectDraft, level: number, students: readonly StudentRow[]): StudentRow[] =>
  students.filter((student) => !draft.groups.some((group) => group.level !== level && !group.is_rest && group.student_ids.includes(student.id)));

// How many students fall into the group of the rest: those named in no group.
export const restCount = (draft: SubjectDraft, students: readonly StudentRow[]): number =>
  students.filter((student) => !draft.groups.some((group) => !group.is_rest && group.student_ids.includes(student.id))).length;

export function addGroup(draft: SubjectDraft, wanted?: number, levels: readonly number[] = scaleLevels()): SubjectDraft {
  const level = wanted ?? nextLevel(draft, levels);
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

// Everyone means the whole class: the chosen level becomes the only catch-all and every explicit selection elsewhere is cleared.
export const setSummaryEveryone = (draft: SubjectDraft, level: number): SubjectDraft => ({
  ...draft,
  groups: draft.groups.map((group) => ({ ...group, is_rest: group.level === level, student_ids: [] })),
});

// Turning Everyone into Selected Students preserves who it currently covers.
export const setSummarySelected = (draft: SubjectDraft, level: number, students: readonly StudentRow[]): SubjectDraft => {
  const explicit = new Set(draft.groups.filter((group) => group.level !== level && !group.is_rest).flatMap((group) => group.student_ids));
  return {
    ...draft,
    groups: draft.groups.map((group) => (group.level === level ? { ...group, is_rest: false, student_ids: students.filter((student) => !explicit.has(student.id)).map((student) => student.id) } : group)),
  };
};

// Selecting students from a level covered by Everyone turns that catch-all into an explicit group containing everyone left behind.
export const moveSummaryStudents = (draft: SubjectDraft, level: number, ids: readonly string[], students: readonly StudentRow[]): SubjectDraft => {
  const everyone = draft.groups.find((group) => group.is_rest && group.level !== level);
  if (!everyone) return setStudents(draft, level, ids);
  const moved = new Set(ids);
  const explicitElsewhere = new Set(
    draft.groups
      .filter((group) => group.level !== level && group.level !== everyone.level && !group.is_rest)
      .flatMap((group) => group.student_ids)
      .filter((id) => !moved.has(id)),
  );
  const left = students.filter((student) => !moved.has(student.id) && !explicitElsewhere.has(student.id)).map((student) => student.id);
  return {
    ...draft,
    groups: draft.groups.map((group) => {
      if (group.level === level) return { ...group, is_rest: false, student_ids: [...ids] };
      if (group.level === everyone.level) return { ...group, is_rest: false, student_ids: left };
      return { ...group, student_ids: group.student_ids.filter((id) => !moved.has(id)) };
    }),
  };
};

export type SummaryMove = { from: number; to: number; names: string[] };

// Moves between saved and draft level assignments, grouped by source and destination. Initial assignment from no level is not a move.
export function summaryMoves(before: SubjectDraft, after: SubjectDraft, students: readonly StudentRow[]): SummaryMove[] {
  const levelOf = (draft: SubjectDraft, studentId: string) => groupOf(draft, studentId)?.level ?? null;
  const moves = new Map<string, SummaryMove>();
  for (const student of students) {
    const from = levelOf(before, student.id);
    const to = levelOf(after, student.id);
    if (from === null || to === null || from === to) continue;
    const key = `${from}:${to}`;
    const move = moves.get(key) ?? { from, to, names: [] };
    move.names.push(student.full_name);
    moves.set(key, move);
  }
  return [...moves.values()];
}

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

// The months a narrative may be opened for: those of the school year up to this month, oldest first, and the one asked for. Never counted from the
// month chosen, or the later ones would go away once an earlier one is picked. Before the school year is read, the twelve months up to this one.
export function narrativeMonthOptions(selected: string, schoolMonths: readonly string[], current: string): string[] {
  const base = schoolMonths.length > 0 ? schoolMonths : narrativeMonths(current, 11, 0);
  return [...new Set([...base.filter((value) => value <= current), selected])].sort();
}

const DECISION_LABEL: Record<string, string> = { SUBMITTED: "Sent to Editor", APPROVED: "Approved", REVISION_REQUESTED: "Revision Requested", WITHDRAWN: "Pulled Back from Editor", EDIT_REVISION_REQUESTED: "Student Edit Sent Back", RETURNED_TO_DRAFT: "Returned to Draft" };

// What a phase of a class report chain is called, by its place, as the server names it: the last phase of a Mid Semester or Semester chain is the
// sign-off of the principal, a lone phase is the editor, the others are counted. The phases of the IEP stay unnamed.
export function reviewPhaseName(kind: ReviewKind, position: number, count: number): string | null {
  if (kind !== ReviewKind.CLASS_REPORT && kind !== ReviewKind.CLASS_MID_SEMESTER && kind !== ReviewKind.CLASS_SEMESTER) return null;
  const signs = kind !== ReviewKind.CLASS_REPORT && count > 1;
  if (signs && position === count - 1) return ReviewPhaseName.SIGN_OFF;
  const reviews = signs ? count - 1 : count;
  return reviews === 1 ? ReviewPhaseName.EDITOR : `${ReviewPhaseName.REVIEW} ${position + 1}`;
}

// The last phase of a Mid Semester or Semester chain with more than one phase is the sign-off; every other phase of a class chain reviews; the IEP has neither.
export function reviewPhaseRole(kind: ReviewKind, position: number, count: number): ReviewPhaseRole | null {
  if (reviewPhaseName(kind, position, count) === null) return null;
  return kind !== ReviewKind.CLASS_REPORT && count > 1 && position === count - 1 ? ReviewPhaseRole.SIGN_OFF : ReviewPhaseRole.REVIEW;
}

// Whether a candidate may sit in a phase of that role.
export const fitsRole = (candidate: { can_review: boolean; can_sign_off: boolean }, role: ReviewPhaseRole | null) =>
  role === null || (role === ReviewPhaseRole.SIGN_OFF ? candidate.can_sign_off : candidate.can_review);

// The note of a narrative that waits with the editor while nobody can decide on it: no review phases for its report, or no reviewer left in the phase.
export const reviewUnsetNote = (narrative: Pick<ClassNarrative, "status" | "review"> | null) => {
  if (narrative?.status !== NarrativeStatus.EDITOR_REVIEW || !narrative.review.blocked) return null;
  return narrative.review.blocked === ReviewBlock.NO_PHASES ? ClassNarrativeText.NO_REVIEW_PHASES : ClassNarrativeText.NO_REVIEWER_LEFT;
};

// What a review phase is called: its name, or its number.
export const phaseLabel = (position: number, name?: string | null) => name?.trim() || `${ReviewChainText.PHASE} ${position + 1}`;

// Who the narrative waits for: the phase that holds it and how many of its reviewers approved; null when it is not with the editor or a lone reviewer decides it.
export function waitingFor(review: Pick<ClassNarrative["review"], "phases" | "phase">): string | null {
  if (review.phase === null) return null;
  const phase = review.phases.find((row) => row.position === review.phase);
  if (!phase || (review.phases.length < 2 && phase.reviewers.length < 2)) return null;
  const approved = phase.reviewers.filter((row) => row.approved).length;
  const progress = phase.reviewers.length > 1 ? ` (${approved} of ${phase.reviewers.length} approved)` : "";
  return `${ReviewChainText.WAITING_FOR} ${phaseLabel(review.phase, phase.name)}${progress}`;
}

// The number of each revision request (Revision 1, Revision 2), counted from the oldest: the reviews come newest first.
const revisionNumbers = (reviews: readonly NarrativeReview[]) => {
  let round = reviews.filter((entry) => entry.decision === REVISION_REQUESTED).length + 1;
  return reviews.map((entry) => (entry.decision === REVISION_REQUESTED ? --round : null));
};
const REVISION_REQUESTED = "REVISION_REQUESTED";

// The phase is named only when the review has more than one.
// How the editor answered an unclear point: closed, or replied to in a later revision.
const answerOf = (point: { closed?: { by: string } | undefined; replied_in?: string | undefined }, roundOf: ReadonlyMap<string, number | null>) =>
  point.closed
    ? { answer: point.closed.by ? `${ClassNarrativeText.CLOSED_BY} · ${point.closed.by}` : ClassNarrativeText.CLOSED_BY }
    : point.replied_in
      ? { answer: `${ClassNarrativeText.REPLIED_IN} ${ClassNarrativeText.REVISION_NUMBER} ${roundOf.get(point.replied_in) ?? ""}`.trim() }
      : {};

export function narrativeTrail(reviews: readonly NarrativeReview[], phases: number | readonly { position: number; name?: string | null }[] = 1, subjects: readonly { subject_id: string; subject_name: string }[] = [], events: readonly { id: string; title: string }[] = [], students: readonly StudentRow[] = []) {
  const phaseCount = typeof phases === "number" ? phases : phases.length;
  const nameOf = (position: number) => (typeof phases === "number" ? null : phases.find((row) => row.position === position)?.name);
  const rounds = revisionNumbers(reviews);
  const roundOf = new Map(reviews.map((review, index) => [review.id, rounds[index] ?? null]));
  return reviews.map((entry, index) => {
    const points = entry.decision === REVISION_REQUESTED ? pointsOf(entry) : [];
    return {
      // A revision request lists its points, each with what the writer asked, instead of all its words run together.
      points: points.map((point) => ({ label: revisionLabel(point.target, subjects, events, [], students), text: point.comment, ...(point.question ? { reply: { label: point.question.by ? `${ClassNarrativeText.WRITER_ASKED} · ${point.question.by}` : ClassNarrativeText.WRITER_ASKED, text: point.question.text } } : {}), ...answerOf(point, roundOf) })),
      key: `${entry.created_at}-${index}`,
      what: `${rounds[index] !== null ? `${ClassNarrativeText.REVISION_NUMBER} ${rounds[index]} ${ClassNarrativeText.REVISION_REQUESTED_SUFFIX}` : DECISION_LABEL[entry.decision] ?? entry.decision}${phaseCount > 1 && entry.phase !== null ? ` (${phaseLabel(entry.phase, nameOf(entry.phase))})` : ""}`,
      who: entry.actor_name,
      when: formatSchoolDateTime(entry.created_at, SCHOOL_TIME_ZONE),
      comment: points.length > 0 ? undefined : entry.comment,
    };
  });
}

// A short list of names: the first few, then how many more ("English, Mathematics and 3 more").
export function namesOf(names: readonly string[], shown = 2): string {
  if (names.length <= shown + 1) return names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
  return `${names.slice(0, shown).join(", ")} and ${names.length - shown} more`;
}

export function narrativeWaiting(pending: readonly { name: string; writers: readonly string[] }[]) {
  if (pending.length === 0) return null;
  if (pending.length === 1) {
    const item = pending[0]!;
    return { direct: `${ClassNarrativeText.WAITING_FOR_SECTION} ${item.name}${item.writers.length > 0 ? ` · ${item.writers.join(", ")}` : ""}`, count: 1, items: [] };
  }
  return {
    direct: null,
    count: pending.length,
    items: pending.map((item) => ({ label: item.name, hint: item.writers.join(", ") })),
  };
}

// Where the narrative goes next, one stop at a time: the subjects done, the editor, the reports of the students, and the guardians.
export function narrativeTrack(narrative: ClassNarrative, reviews: readonly NarrativeReview[]): TrackStep[] {
  // The subjects with a writer, and the homeroom summary of a monthly narrative that has a homeroom teacher.
  const needed = [...narrative.subjects.filter((subject) => subject.has_writer), ...(narrative.summary?.has_writer ? [{ subject_name: ClassNarrativeText.NEXT_SUMMARY_NAME, done: narrative.summary.done }] : [])];
  const left = needed.filter((subject) => !subject.done);
  const status = narrative.status;
  const approved = status === NarrativeStatus.APPROVED;
  const sentToEditor = status === NarrativeStatus.EDITOR_REVIEW || approved;
  const decision = reviews.find((entry) => entry.decision === "APPROVED");
  const revision = reviews.find((entry) => entry.decision === "REVISION_REQUESTED");
  const subjects: TrackStep = sentToEditor || (needed.length > 0 && left.length === 0)
    ? { key: "subjects", title: ClassNarrativeText.NEXT_SUBJECTS, status: ClassNarrativeText.NEXT_DONE, tone: BadgeTone.SUCCESS, details: [`${needed.length} ${IepDeliveryText.OF} ${needed.length} ${ClassNarrativeText.NEXT_DONE_COUNT}`] }
    : { key: "subjects", title: ClassNarrativeText.NEXT_SUBJECTS, status: IepDeliveryText.TRACK_WAITING, tone: BadgeTone.INFO, details: [`${needed.length - left.length} ${IepDeliveryText.OF} ${needed.length} ${ClassNarrativeText.NEXT_DONE_COUNT}`, ...(left.length > 0 ? [`${ClassNarrativeText.NEXT_LEFT} ${namesOf(left.map((subject) => subject.subject_name))}`] : [])] };
  const editor: TrackStep =
    status === NarrativeStatus.EDITOR_REVIEW
      ? { key: "editor", title: ClassNarrativeText.NEXT_EDITOR, status: IepDeliveryText.TRACK_WAITING, tone: BadgeTone.INFO, details: [ClassNarrativeText.NEXT_WAITING_EDITOR] }
      : approved
        ? { key: "editor", title: ClassNarrativeText.NEXT_EDITOR, status: ClassNarrativeText.NEXT_APPROVED, tone: BadgeTone.SUCCESS, details: decision ? [formatSchoolDateTime(decision.created_at, SCHOOL_TIME_ZONE), decision.actor_name] : [] }
        : status === NarrativeStatus.REVISION_REQUESTED
          ? { key: "editor", title: ClassNarrativeText.NEXT_EDITOR, status: ClassNarrativeText.NEXT_REVISION, tone: BadgeTone.WARNING, details: revision?.comment ? [revision.comment] : [] }
          : { key: "editor", title: ClassNarrativeText.NEXT_EDITOR, status: ClassNarrativeText.NEXT_NOT_YET, tone: BadgeTone.NEUTRAL, details: [] };
  const reports: TrackStep = approved
    ? { key: "reports", title: ClassNarrativeText.NEXT_REPORTS, status: ClassNarrativeText.NEXT_DONE, tone: BadgeTone.SUCCESS, details: [ClassNarrativeText.NEXT_FILLED] }
    : { key: "reports", title: ClassNarrativeText.NEXT_REPORTS, status: ClassNarrativeText.NEXT_NOT_YET, tone: BadgeTone.NEUTRAL, details: [ClassNarrativeText.NEXT_AFTER_APPROVAL] };
  const delivery = narrative.delivery;
  const guardians: TrackStep =
    delivery?.state === "SENT"
      ? { key: "guardians", title: ClassNarrativeText.NEXT_GUARDIANS, status: ClassNarrativeText.NEXT_SENT, tone: BadgeTone.SUCCESS, details: [] }
      : delivery?.state === "SCHEDULED"
        ? { key: "guardians", title: ClassNarrativeText.NEXT_GUARDIANS, status: ClassNarrativeText.NEXT_SCHEDULED, tone: BadgeTone.INFO, details: delivery.send_on ? [`${ClassNarrativeText.NEXT_GOES_OUT} ${shortDateLabel(delivery.send_on)}`] : [] }
        : delivery?.state === "FAILED"
          ? { key: "guardians", title: ClassNarrativeText.NEXT_GUARDIANS, status: ClassNarrativeText.NEXT_FAILED, tone: BadgeTone.DANGER, details: delivery.note ? [delivery.note] : [] }
          : { key: "guardians", title: ClassNarrativeText.NEXT_GUARDIANS, status: ClassNarrativeText.NEXT_NOT_YET, tone: BadgeTone.NEUTRAL, details: [ClassNarrativeText.NEXT_AFTER_APPROVAL] };
  return [subjects, editor, reports, guardians];
}

// The same way to the families as a short list of dots: the teachers writing, each phase of the review, then the families.
// What the Final Check asks for after approval, each counted on its own; photos for now, more may join the list.
const CHECK_LABEL: Record<FinalCheckKey, string> = {
  [FinalCheckKey.HIGHLIGHTS]: NarrativeStepText.CHECK_PHOTOS,
  [FinalCheckKey.FORMAL]: NarrativeStepText.CHECK_FORMAL,
  [FinalCheckKey.SIGNATURE]: NarrativeStepText.CHECK_SIGNATURE,
  [FinalCheckKey.EXCELLENCE]: NarrativeStepText.CHECK_EXCELLENCE,
};
// The checks the server counts, or the highlight photos of a monthly report read before it counted them.
const finalChecks = (delivery: ClassNarrative["delivery"]) =>
  delivery?.checks ? delivery.checks.map((check) => ({ label: CHECK_LABEL[check.key], have: check.have, total: check.total })) : delivery?.photos ? [{ label: NarrativeStepText.CHECK_PHOTOS, have: delivery.photos.have, total: delivery.photos.total }] : [];
// A photo the report needs is still missing: nobody approves the narrative before it is there.
export const photosShort = (delivery: ClassNarrative["delivery"]) => finalChecks(delivery).some((check) => check.have < check.total);
const checkMeta = (checks: readonly { label: string; have: number; total: number }[]) => checks.map((check) => `${check.label} ${check.have} ${NarrativeStepText.PHOTOS_OF} ${check.total}`).join(" · ");

// `withFinalCheck`: the step where the photos every student needs are counted; they are reviewed with the words, so it comes before the review.
export function narrativeSteps(narrative: ClassNarrative, reviews: readonly NarrativeReview[], withFinalCheck = false): { key: string; label: string; meta?: string; state: StepState }[] {
  const needed = [...narrative.subjects.filter((subject) => subject.has_writer), ...(narrative.summary?.has_writer ? [narrative.summary] : [])];
  const doneCount = narrative.progress?.done ?? needed.filter((unit) => unit.done).length;
  const totalCount = narrative.progress?.total ?? needed.length;
  const status = narrative.status;
  const inReview = status === NarrativeStatus.EDITOR_REVIEW;
  const approved = status === NarrativeStatus.APPROVED;
  const dayOf = (iso: string) => shortDateLabel(todayIn(SCHOOL_TIME_ZONE, new Date(iso)));
  const submitted = reviews.find((entry) => entry.decision === "SUBMITTED");
  const written = inReview || approved
    ? { state: StepState.DONE, meta: submitted ? dayOf(submitted.created_at) : undefined }
    : { state: StepState.CURRENT, meta: status === NarrativeStatus.REVISION_REQUESTED ? NarrativeStepText.REVISION : `${doneCount} ${NarrativeStepText.DONE_OF} ${totalCount} ${NarrativeStepText.SUBJECTS_DONE}` };
  const phases = narrative.review.phases.length > 0 ? narrative.review.phases : [{ position: 0, name: null, reviewers: [] }];
  const reviewSteps = phases.map((phase) => {
    const state = approved || (inReview && narrative.review.phase !== null && phase.position < narrative.review.phase) ? StepState.DONE : inReview && (narrative.review.phase ?? 0) === phase.position ? StepState.CURRENT : StepState.OPEN;
    const label = phase.name?.trim() || (phases.length === 1 ? NarrativeStepText.EDITOR : `${NarrativeStepText.PHASE} ${phase.position + 1}`);
    const names = phase.reviewers.map((row) => row.name);
    // With no phases set for the report, or nobody left in the phase that holds it, nobody decides yet: the step says so.
    const blocked = narrative.review.blocked;
    const nobody = blocked === ReviewBlock.NO_PHASES ? NarrativeStepText.NOBODY : blocked === ReviewBlock.NO_REVIEWER_LEFT && narrative.review.phase === phase.position ? NarrativeStepText.NOBODY_LEFT : null;
    const meta = nobody ?? (names.length > 0 ? namesOf(names) : undefined);
    return { key: `phase-${phase.position}`, label, ...(meta ? { meta } : {}), state };
  });
  const delivery = narrative.delivery;
  const checks = finalChecks(delivery);
  const counted = inReview || approved;
  const short = counted && checks.some((check) => check.have < check.total) && delivery?.state !== "SENT";
  // Before the last phase the check only says how far the photos are; it is the step at hand from the sign-off on.
  const lastPhase = phases.at(-1)!.position;
  const reached = approved || (inReview && (narrative.review.phase ?? 0) >= lastPhase);
  const check = delivery?.state === "SENT" || (reached && checks.length > 0 && !short)
    ? { state: StepState.DONE, meta: NarrativeStepText.CHECKED }
    : short
      ? { state: reached ? StepState.CURRENT : StepState.OPEN, meta: checkMeta(checks.filter((check) => check.have < check.total)) }
      : counted && checks.length > 0
        ? { state: StepState.OPEN, meta: NarrativeStepText.CHECKED }
        : { state: StepState.OPEN, meta: NarrativeStepText.IN_REVIEW };
  const finalCheck = withFinalCheck ? [{ key: "final-check", label: NarrativeStepText.FINAL_CHECK, ...check }] : [];
  const sent = delivery?.state === "SENT"
    ? { state: StepState.DONE, meta: delivery.send_on ? `${NarrativeStepText.SENT_ON} ${shortDateLabel(delivery.send_on)}` : undefined }
    : delivery?.state === "FAILED"
      ? { state: StepState.CURRENT, meta: delivery.note ?? NarrativeStepText.FAILED }
      : approved && short && delivery?.send_on && delivery.send_on <= todayIn(SCHOOL_TIME_ZONE)
        ? { state: StepState.OPEN, meta: NarrativeStepText.WAITING_FOR_PHOTOS }
        : { state: StepState.OPEN, meta: delivery?.send_on ? `${NarrativeStepText.GOES_OUT} ${shortDateLabel(delivery.send_on)}` : NarrativeStepText.AFTER_APPROVAL };
  // The Final Check is the audit before the last phase, the sign-off.
  return [{ key: "written", label: NarrativeStepText.WRITTEN, ...written }, ...reviewSteps.slice(0, -1), ...finalCheck, ...reviewSteps.slice(-1), { key: "sent", label: NarrativeStepText.SENT, ...sent }];
}

const STATUS_WORD: Record<string, string> = { DRAFT: "Draft", EDITOR_REVIEW: "Editor Review", REVISION_REQUESTED: "Revision Requested", APPROVED: "Approved" };
const STATUS_TONE: Record<string, "success" | "info" | "warning" | "danger"> = { DRAFT: "warning", EDITOR_REVIEW: "info", REVISION_REQUESTED: "danger", APPROVED: "success" };

// A month or a semester in its picker with a dot of where its narrative stands; grey while there is none.
export const withStatus = (value: string, label: string, status: string | undefined) => ({
  value,
  label,
  tone: (status && STATUS_TONE[status]) || ("neutral" as const),
  hint: (status && STATUS_WORD[status]) || ClassNarrativeText.NOT_STARTED,
});

// The students put at a level of an objective in the order of the class.
export const studentsAt = (row: ObjectiveRow, level: number, students: readonly StudentRow[]): StudentRow[] => students.filter((student) => row.levels[student.id] === level);

// The students with no level yet at the objective.
export const withoutLevel = (row: ObjectiveRow, students: readonly StudentRow[]): StudentRow[] => assessedBy(row, students).filter((student) => row.levels[student.id] === undefined);

// How many students still need a level, over every objective with words.
export const unleveled = (draft: SubjectDraft, students: readonly StudentRow[]): number => draft.objectives.filter((row) => row.text.trim() !== "").reduce((sum, row) => sum + withoutLevel(row, students).length, 0);

// The students of a level at one objective are set at once; each leaves the level they were at, so a student is in one place.
export const setObjectiveStudents = (draft: SubjectDraft, objectiveId: string, level: number, ids: readonly string[]): SubjectDraft => ({
  ...draft,
  objectives: draft.objectives.map((row) => {
    if (row.id !== objectiveId) return row;
    const levels = Object.fromEntries(Object.entries(row.levels).filter(([id, at]) => at !== level && !ids.includes(id)));
    return { ...row, levels: { ...levels, ...Object.fromEntries(ids.map((id) => [id, level])) } };
  }),
});

// The name of a level at an objective: the words of the subject's scale, or the general name when it has none.
export const levelName = (names: readonly string[], level: number): string => names[level - 1] ?? NARRATIVE_LEVEL_NAME[level] ?? `${ClassNarrativeText.LEVEL} ${level}`;


// Every student of the class at the objective goes to the level, whatever they had.
export const setEveryone = (draft: SubjectDraft, objectiveId: string, level: number, students: readonly StudentRow[]): SubjectDraft => ({
  ...draft,
  objectives: draft.objectives.map((row) => (row.id === objectiveId ? { ...row, levels: { ...row.levels, ...Object.fromEntries(assessedBy(row, students).map((student) => [student.id, level])) } } : row)),
});

const groupProblems = (draft: SubjectDraft, parts: readonly NarrativePart[], students: readonly StudentRow[], subjects: readonly string[]): NarrativeDoneProblem[] => {
  const found: NarrativeDoneProblem[] = [];
  if (students.length > 0 && (draft.groups.length === 0 || leftOut(draft, students).length > 0)) found.push(NarrativeDoneProblem.STUDENTS_LEFT_OUT);
  if (draft.groups.some((group) => (group.is_rest || group.student_ids.length > 0) && parts.some((part) => (group.texts[part] ?? "").trim() === ""))) found.push(NarrativeDoneProblem.TEXT_MISSING);
  if (draft.groups.some((group) => parts.some((part) => classUnknownTokens(group.texts[part] ?? "", subjects).length > 0))) found.push(NarrativeDoneProblem.UNKNOWN_TOKEN);
  return found;
};

// What is still missing before the subject can be marked as done; the rules of the server. A monthly subject: an objective and a level for every student at
// every objective (its learning focus is the one of the summary). A Mid Semester or Semester one: the learning focus, every student in a level or The Rest, and every text of every level.
export function doneProblemsOf(draft: SubjectDraft, kind: NarrativeKind, students: readonly StudentRow[], subjects: readonly string[] = [], byReligion = false): NarrativeDoneProblem[] {
  const found: NarrativeDoneProblem[] = [];
  if (!isPeriodKind(kind)) {
    const written = draft.objectives.filter((row) => row.text.trim() !== "");
    if (written.length === 0) found.push(NarrativeDoneProblem.NO_OBJECTIVES);
    else if (unleveled(draft, students) > 0) found.push(NarrativeDoneProblem.LEVELS_MISSING);
    if (byReligion && withoutReligion(students).length > 0) found.push(NarrativeDoneProblem.RELIGION_MISSING);
    if (byReligion && written.length > 0 && religionTabs(students, written).some((tab) => tab.objectives === 0)) found.push(NarrativeDoneProblem.RELIGION_NO_OBJECTIVES);
    if (byReligion && unsetObjectives(written).length > 0) found.push(NarrativeDoneProblem.OBJECTIVE_RELIGION_MISSING);
    return found;
  }
  if (draft.focus.trim() === "") found.push(NarrativeDoneProblem.NO_FOCUS);
  return [...found, ...groupProblems(draft, PERIOD_PARTS, students, subjects)];
}

// What the homeroom summary still needs: the general focus, every student in a level or The Rest, and every part of every level.
export const summaryDoneProblemsOf = (draft: SubjectDraft, students: readonly StudentRow[], levels: readonly number[] = scaleLevels(), subjects: readonly string[] = []): NarrativeDoneProblem[] => [
  ...(draft.focus.trim() === "" ? [NarrativeDoneProblem.NO_FOCUS] : []),
  ...(!levels.every((level) => draft.groups.some((group) => group.level === level)) ? [NarrativeDoneProblem.SUMMARY_LEVELS_MISSING] : []),
  ...groupProblems(draft, SUMMARY_PARTS, students, subjects),
];

// What a Send of the saved revision points does, with how many there are.
// What Reply on an unclear point opens: the same place without the words of the page, those words as the ones to change, and the point it answers.
export const unclearReply = (target: NarrativeRevisionTarget, reviewId: string, index: number) => {
  const { selected_text: quote, source_text: _source, ...place } = target;
  return { target: place, quote: quote ?? "", replyTo: { review_id: reviewId, item_index: index } };
};

export const unclearLeftMessage = (count: number) => `${count} unclear ${count === 1 ? "point needs" : "points need"} a Reply or Close`;
export const sendRevisionMessage = (count: number) => `${count} revision ${count === 1 ? "point goes" : "points go"} back to the teachers, and the narrative returns to them for changes.`;

// What a revision point is about, in words: the summary, one part of a level, or a subject and its part.
// A section by name with its writers, as the narrative lists every one whatever the reader sees.
export type NamedSection = { key: string; name: string; writers: string[] };

// The key of the section a point is on, as `sections` names it: a subject id, "summary", or "event:<id>"; null for the whole narrative.
export const revisionSectionKey = (target: NarrativeRevisionTarget): string | null =>
  target.scope === "PHOTO" ? (target.subject_id ?? (target.event_id ? `event:${target.event_id}` : SUMMARY_KEY)) : target.scope === "GENERAL" ? null : target.scope === "EVENT" ? `event:${target.event_id ?? ""}` : target.scope === "SUMMARY" || target.scope === "SUMMARY_PART" ? SUMMARY_KEY : (target.subject_id ?? null);

export function revisionLabel(target: NarrativeRevisionTarget, subjects: readonly { subject_id: string; subject_name: string }[], events: readonly { id: string; title: string }[] = [], sections: readonly NamedSection[] = [], students: readonly StudentRow[] = []): string {
  if (target.scope === "GENERAL") return ClassNarrativeText.WHOLE_NARRATIVE;
  if (target.scope === "PHOTO") {
    const where = target.subject_id ? subjects.find((row) => row.subject_id === target.subject_id)?.subject_name : target.event_id ? events.find((row) => row.id === target.event_id)?.title : undefined;
    return [ClassNarrativeText.PHOTO_POINT, students.find((row) => row.id === target.student_id)?.full_name ?? ClassNarrativeText.STUDENT, ...(where ? [where] : [])].join(" · ");
  }
  if (target.scope === "EVENT") return `${ClassNarrativeText.EXCELLENCE} · ${events.find((row) => row.id === target.event_id)?.title ?? ""}`;
  if (target.scope === "SUMMARY") return ClassNarrativeText.FOCUS;
  if (target.scope === "SUMMARY_PART") return target.part ? `${ClassNarrativeText.LEVEL} ${target.level ?? ""} · ${NARRATIVE_PART_LABEL[target.part]}` : `${ClassNarrativeText.LEVEL} ${target.level ?? ""}`;
  const subject = subjects.find((row) => row.subject_id === target.subject_id)?.subject_name ?? sections.find((row) => row.key === target.subject_id)?.name ?? ClassNarrativeText.SUBJECT;
  const level = target.level === undefined ? "" : ` · ${ClassNarrativeText.LEVEL} ${target.level}`;
  return target.scope === "SUBJECT_PART" && target.part ? `${subject}${level} · ${NARRATIVE_PART_LABEL[target.part]}` : `${subject}${level}`;
}

// The points of one revision request with their own words, where they stand, and what the writer asked; an older request kept one comment for all.
const pointsOf = (review: NarrativeReview) =>
  review.items?.map((item) => ({ target: item.target, comment: item.comment, status: item.status, question: item.question, closed: item.closed, replied_in: item.replied_in })) ??
  (review.targets ?? (review.target ? [review.target] : [])).map((target) => ({ target, comment: review.comment, status: NarrativeRevisionStatus.OPEN, question: undefined, closed: undefined, replied_in: undefined }));

// Every point of every revision request, each with its own words, grouped by request from the newest. Older requests kept one comment for all their
// targets, so that comment stands for each of them.
// `view`: every section by name, and whether a point is on a section of the reader; a point on another teacher's section is shown named with its writers, as information.
export function revisionRequestsOf(
  reviews: readonly NarrativeReview[],
  subjects: readonly { subject_id: string; subject_name: string }[],
  events: readonly { id: string; title: string }[] = [],
  view: { sections: readonly NamedSection[]; mine: (target: NarrativeRevisionTarget) => boolean; students?: readonly StudentRow[] } = { sections: [], mine: () => true },
) {
  const writersOf = (target: NarrativeRevisionTarget) => view.sections.find((row) => row.key === revisionSectionKey(target))?.writers ?? [];
  const rounds = revisionNumbers(reviews);
  const roundOf = new Map(reviews.map((review, index) => [review.id, rounds[index] ?? null]));
  return reviews.flatMap((review, index) => {
    const round = rounds[index];
    if (round === null || round === undefined) return [];
    const points = pointsOf(review);
    if (points.length === 0) return [];
    return [{ key: review.id, round, when: formatSchoolDateTime(review.created_at, SCHOOL_TIME_ZONE), who: review.actor_name, points: points.map((point, at) => ({ key: `${review.id}:${at}`, reviewId: review.id, index: at, closed: point.closed ?? null, repliedIn: point.replied_in ? (roundOf.get(point.replied_in) ?? null) : null, target: point.target, label: revisionLabel(point.target, subjects, events, view.sections, view.students), mine: view.mine(point.target), writers: view.mine(point.target) ? [] : writersOf(point.target), quote: point.target.selected_text ?? "", comment: point.comment, status: point.status, question: point.question ?? null })) }];
  });
}

// The tabs of the review panel: what happens next and the trail always, the revisions once one was asked, counting the points of the latest request.
// `attention`: something in Revisions waits for the viewer, marked with a dot.
export function reviewPanelTabs(reviews: readonly NarrativeReview[], subjects: readonly { subject_id: string; subject_name: string }[], attention = false) {
  const latest = revisionRequestsOf(reviews, subjects)[0];
  return [
    { value: ReviewPanelTab.NEXT, label: REVIEW_PANEL_TAB_LABEL[ReviewPanelTab.NEXT] },
    ...(latest ? [{ value: ReviewPanelTab.REVISIONS, label: REVIEW_PANEL_TAB_LABEL[ReviewPanelTab.REVISIONS], count: latest.points.length, dot: attention }] : []),
    { value: ReviewPanelTab.TRAIL, label: REVIEW_PANEL_TAB_LABEL[ReviewPanelTab.TRAIL] },
  ];
}

// Sent back for revision, the panel opens on the revisions; otherwise on what happens next.
// `unclearLeft`: the editor still has unclear points to answer, which are in Revisions.
// `yours`: false for a writer with no open point on their own sections, who starts on what happens next.
export const reviewPanelStart = (status: string | null | undefined, tabs: readonly { value: ReviewPanelTab }[], unclearLeft = 0, yours = true) =>
  ((status === NarrativeStatus.REVISION_REQUESTED && yours) || unclearLeft > 0) && tabs.some((tab) => tab.value === ReviewPanelTab.REVISIONS) ? ReviewPanelTab.REVISIONS : ReviewPanelTab.NEXT;


// The words some students have nothing for, one group per student: the part and the word.
export function tokenGapGroups(gaps: readonly { student_id: string; student_name: string; section: string; token: string }[]) {
  const byStudent = new Map<string, { title: string; items: { label: string; hint: string }[] }>();
  for (const gap of gaps) {
    const group = byStudent.get(gap.student_id) ?? { title: gap.student_name, items: [] };
    group.items.push({ label: gap.section, hint: gap.token });
    byStudent.set(gap.student_id, group);
  }
  return [...byStudent.values()];
}

// The point about the photos of a student a reviewer may write from the section open on the page of the student: the highlight photos of a monthly report, the
// formal and the signature photo, the gallery of an activity, or the photo of an event. Any other section has no photo.
export function photoPointOf(active: string | null, studentId: string): NarrativeRevisionTarget | null {
  if (!active || !studentId) return null;
  if (active === REPORT_PHOTOS_ID || active === MidPhotoSection.FORMAL || active === MidPhotoSection.SIGNATURE) return { scope: "PHOTO", student_id: studentId };
  const activity = midSectionId("");
  const event = midEventSectionId("");
  if (active.startsWith(activity)) return { scope: "PHOTO", student_id: studentId, subject_id: active.slice(activity.length) };
  if (active.startsWith(event)) return { scope: "PHOTO", student_id: studentId, event_id: active.slice(event.length) };
  return null;
}
