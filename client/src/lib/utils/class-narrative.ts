import { ClassNarrativeText, NarrativeDoneProblem, NarrativeStepText, NARRATIVE_LEVEL_NAME, NARRATIVE_LEVELS, NarrativeKind, NarrativePart, NarrativeProblem, NarrativeStatus, PERIOD_PARTS, ReviewChainText, SUMMARY_PARTS, isPeriodKind } from "#lib/constants/class-narrative.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { type ReportScale, SCALE_LEVEL_NAMES } from "#lib/constants/class-report.ts";
import { SCHOOL_TIME_ZONE } from "#lib/constants/attendance.ts";
import { IepDeliveryText } from "#lib/constants/copy.ts";
import { BadgeTone, StepState } from "#lib/constants/ui.ts";
import type { TrackStep } from "#lib/utils/delivery-track.ts";
import { formatSchoolDateTime, shortDateLabel, todayIn } from "#lib/utils/school-date.ts";
import type { ClassNarrative, NarrativeReview, NarrativeSubject, NarrativeSummary } from "#lib/validation/class-narrative.ts";
import type { NarrativeSaveBody } from "#lib/api/class-narrative-api.ts";

export type GroupDraft = { level: number; is_rest: boolean; student_ids: string[]; texts: Record<NarrativePart, string> };
// `levels` is the level of each student at the objective, by student; a student with no entry has none yet.
export type ObjectiveRow = { id: string; text: string; levels: Record<string, number> };
export type SubjectDraft = { focus: string; objectives: ObjectiveRow[]; groups: GroupDraft[] };
export type StudentRow = { id: string; full_name: string };

const emptyTexts = (): Record<NarrativePart, string> => ({
  [NarrativePart.HIGHLIGHTS]: "",
  [NarrativePart.ACCOMPLISHMENTS]: "",
  [NarrativePart.AREAS_OF_GROWTH]: "",
  [NarrativePart.GOALS_NEXT_MONTH]: "",
  [NarrativePart.CLASSROOM_SUPPORT]: "",
  [NarrativePart.PARENTAL_SUPPORT]: "",
  [NarrativePart.CLOSING]: "",
});

// The parts a subject writes: in the Mid Semester and Semester reports every activity has the five texts; a monthly subject writes none (the levels of its
// objectives instead), and the homeroom summary has its own.
export const partsOf = (kind: NarrativeKind = NarrativeKind.MONTHLY): readonly NarrativePart[] => (isPeriodKind(kind) ? PERIOD_PARTS : []);

// The kind the address names, the monthly report when it names none.
export const readKind = (value: string | null): NarrativeKind => Object.values(NarrativeKind).find((kind) => kind === value) ?? NarrativeKind.MONTHLY;

export const partMax = (part: NarrativePart) => (part === NarrativePart.CLOSING ? LIMITS.REPORT_CLOSING_MAX : LIMITS.REPORT_TEXT_MAX);

export function draftOf(subject: NarrativeSubject): SubjectDraft {
  return {
    focus: subject.focus,
    objectives: subject.objectives.map((row) => ({ ...row, levels: { ...(subject.objective_levels[row.id] ?? {}) } })),
    groups: groupsOf(subject.groups),
  };
}

const groupsOf = (groups: NarrativeSubject["groups"]): GroupDraft[] => groups.map((group) => ({ level: group.level, is_rest: group.is_rest, student_ids: [...group.student_ids], texts: { ...emptyTexts(), ...group.texts } }));

// The homeroom summary as a draft: groups with words, and no focus or objectives.
// The draft of the summary keeps the general learning focus in `focus`.
export const draftOfSummary = (summary: NarrativeSummary): SubjectDraft => ({ focus: summary.focus_general, objectives: [], groups: groupsOf(summary.groups) });

const requestGroups = (draft: SubjectDraft) =>
  draft.groups.map((group) => ({
    level: group.level,
    is_rest: group.is_rest,
    student_ids: group.is_rest ? [] : group.student_ids,
    texts: Object.fromEntries(Object.entries(group.texts).filter(([, text]) => text.trim() !== "").map(([part, text]) => [part, text.trim()])),
  }));

export const summaryRequestOf = (draft: SubjectDraft, version: number) => ({ expected_version: version, focus_general: draft.focus.trim(), groups: requestGroups(draft) });

// What is sent: a part with no words is left out, and the words are trimmed.
export function requestOf(draft: SubjectDraft, version: number): NarrativeSaveBody {
  return {
    expected_version: version,
    focus: draft.focus.trim(),
    objectives: draft.objectives.filter((row) => row.text.trim() !== "").map((row) => ({ id: row.id, text: row.text.trim(), levels: row.levels })),
    groups: requestGroups(draft),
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

const DECISION_LABEL: Record<string, string> = { SUBMITTED: "Sent to Editor", APPROVED: "Approved", REVISION_REQUESTED: "Revision Requested", WITHDRAWN: "Pulled Back from Editor", EDIT_REVISION_REQUESTED: "Student Edit Sent Back" };

// Who the narrative waits for: the phase that holds it and how many of its reviewers approved; null when it is not with the editor or a lone reviewer decides it.
export function waitingFor(review: ClassNarrative["review"]): string | null {
  if (review.phase === null) return null;
  const phase = review.phases.find((row) => row.position === review.phase);
  if (!phase || (review.phases.length < 2 && phase.reviewers.length < 2)) return null;
  const approved = phase.reviewers.filter((row) => row.approved).length;
  const progress = phase.reviewers.length > 1 ? ` (${approved} of ${phase.reviewers.length} approved)` : "";
  return `${ReviewChainText.WAITING_FOR} ${ReviewChainText.PHASE} ${review.phase + 1}${progress}`;
}

export function narrativeTrail(reviews: readonly NarrativeReview[]) {
  return reviews.map((entry, index) => ({
    key: `${entry.created_at}-${index}`,
    what: `${DECISION_LABEL[entry.decision] ?? entry.decision}${entry.phase !== null ? ` (${ReviewChainText.PHASE} ${entry.phase + 1})` : ""}`,
    who: entry.actor_name,
    when: formatSchoolDateTime(entry.created_at, SCHOOL_TIME_ZONE),
    comment: entry.comment,
  }));
}

// A short list of names: the first few, then how many more ("English, Mathematics and 3 more").
export function namesOf(names: readonly string[], shown = 2): string {
  if (names.length <= shown + 1) return names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
  return `${names.slice(0, shown).join(", ")} and ${names.length - shown} more`;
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
export function narrativeSteps(narrative: ClassNarrative, reviews: readonly NarrativeReview[]): { key: string; label: string; meta?: string; state: StepState }[] {
  const needed = [...narrative.subjects.filter((subject) => subject.has_writer), ...(narrative.summary?.has_writer ? [narrative.summary] : [])];
  const doneCount = needed.filter((unit) => unit.done).length;
  const status = narrative.status;
  const inReview = status === NarrativeStatus.EDITOR_REVIEW;
  const approved = status === NarrativeStatus.APPROVED;
  const dayOf = (iso: string) => shortDateLabel(todayIn(SCHOOL_TIME_ZONE, new Date(iso)));
  const submitted = reviews.find((entry) => entry.decision === "SUBMITTED");
  const written = inReview || approved
    ? { state: StepState.DONE, meta: submitted ? dayOf(submitted.created_at) : undefined }
    : { state: StepState.CURRENT, meta: status === NarrativeStatus.REVISION_REQUESTED ? NarrativeStepText.REVISION : `${doneCount} ${NarrativeStepText.DONE_OF} ${needed.length} ${NarrativeStepText.SUBJECTS_DONE}` };
  const phases = narrative.review.phases.length > 0 ? narrative.review.phases : [{ position: 0, reviewers: [] }];
  const reviewSteps = phases.map((phase) => {
    const state = approved || (inReview && narrative.review.phase !== null && phase.position < narrative.review.phase) ? StepState.DONE : inReview && (narrative.review.phase ?? 0) === phase.position ? StepState.CURRENT : StepState.OPEN;
    const label = phases.length === 1 ? NarrativeStepText.EDITOR : `${NarrativeStepText.PHASE} ${phase.position + 1}`;
    const names = phase.reviewers.map((row) => row.name);
    return { key: `phase-${phase.position}`, label, meta: names.length > 0 ? namesOf(names) : NarrativeStepText.NOBODY, state };
  });
  const delivery = narrative.delivery;
  const sent = delivery?.state === "SENT"
    ? { state: StepState.DONE, meta: delivery.send_on ? `${NarrativeStepText.SENT_ON} ${shortDateLabel(delivery.send_on)}` : undefined }
    : delivery?.state === "FAILED"
      ? { state: StepState.CURRENT, meta: delivery.note ?? NarrativeStepText.FAILED }
      : { state: StepState.OPEN, meta: delivery?.send_on ? `${NarrativeStepText.GOES_OUT} ${shortDateLabel(delivery.send_on)}` : NarrativeStepText.AFTER_APPROVAL };
  return [{ key: "written", label: NarrativeStepText.WRITTEN, ...written }, ...reviewSteps, { key: "sent", label: NarrativeStepText.SENT, ...sent }];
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
export const withoutLevel = (row: ObjectiveRow, students: readonly StudentRow[]): StudentRow[] => students.filter((student) => row.levels[student.id] === undefined);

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

// Every student without a level at the objective goes to the level.
// The name of a level at an objective: the words of the subject's scale, or the general name when it has none.
export const levelName = (scale: ReportScale | null, level: number): string => (scale ? SCALE_LEVEL_NAMES[scale][level - 1] : undefined) ?? NARRATIVE_LEVEL_NAME[level] ?? `${ClassNarrativeText.LEVEL} ${level}`;

export const fillObjective = (draft: SubjectDraft, objectiveId: string, level: number, students: readonly StudentRow[]): SubjectDraft => ({
  ...draft,
  objectives: draft.objectives.map((row) => (row.id === objectiveId ? { ...row, levels: { ...row.levels, ...Object.fromEntries(withoutLevel(row, students).map((student) => [student.id, level])) } } : row)),
});


const groupProblems = (draft: SubjectDraft, parts: readonly NarrativePart[], students: readonly StudentRow[]): NarrativeDoneProblem[] => {
  const found: NarrativeDoneProblem[] = [];
  if (students.length > 0 && (draft.groups.length === 0 || leftOut(draft, students).length > 0)) found.push(NarrativeDoneProblem.STUDENTS_LEFT_OUT);
  if (draft.groups.some((group) => parts.some((part) => (group.texts[part] ?? "").trim() === ""))) found.push(NarrativeDoneProblem.TEXT_MISSING);
  return found;
};

// What is still missing before the subject can be marked as done; the rules of the server. A monthly subject: an objective and a level for every student at
// every objective (its learning focus is the one of the summary). A Mid Semester or Semester one: the learning focus, every student in a level or The Rest, and every text of every level.
export function doneProblemsOf(draft: SubjectDraft, kind: NarrativeKind, students: readonly StudentRow[]): NarrativeDoneProblem[] {
  const found: NarrativeDoneProblem[] = [];
  if (!isPeriodKind(kind)) {
    if (draft.objectives.filter((row) => row.text.trim() !== "").length === 0) found.push(NarrativeDoneProblem.NO_OBJECTIVES);
    else if (unleveled(draft, students) > 0) found.push(NarrativeDoneProblem.LEVELS_MISSING);
    return found;
  }
  if (draft.focus.trim() === "") found.push(NarrativeDoneProblem.NO_FOCUS);
  return [...found, ...groupProblems(draft, PERIOD_PARTS, students)];
}

// What the homeroom summary still needs: the general focus, every student in a level or The Rest, and every part of every level.
export const summaryDoneProblemsOf = (draft: SubjectDraft, students: readonly StudentRow[]): NarrativeDoneProblem[] => [...(draft.focus.trim() === "" ? [NarrativeDoneProblem.NO_FOCUS] : []), ...groupProblems(draft, SUMMARY_PARTS, students)];
