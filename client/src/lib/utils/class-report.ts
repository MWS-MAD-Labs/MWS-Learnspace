import { HOMEROOM_GROUP_LABEL, NO_PILLAR_LABEL, PILLAR_LABEL, YOURS_LABEL, ReportPillar, ClassReportQueue, ClassReportQueueStage, ClassReportQueueText, ClassReportStage, ClassReportStatus, ClassReportText, ReportReviewText, PROGRESS_LABEL, ReportHomeroomField, ReportProgress, ReportRailStage, SCALE_LEVEL_NAMES, STATUS_LABEL, StudentReportText, type ReportScale } from "#lib/constants/class-report.ts";
import { ClassNarrativeText, NARRATIVE_PART_LABEL, NARRATIVE_STATUS_LABEL, SUMMARY_PARTS, type NarrativeStatus } from "#lib/constants/class-narrative.ts";
import type { SectionItem } from "#lib/stores/iep-design.svelte.ts";
import type { MonthPanelRow } from "#lib/utils/iep-month-panel.ts";
import { StageLevel } from "#lib/utils/iep-week-panel.ts";
import { BadgeTone, TableAlignment, type TableColumn } from "#lib/constants/ui.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { Permission } from "#lib/constants/permissions.ts";
import type { ReportOverview, ReportSection, StudentReport, StudentReportSubject } from "#lib/validation/class-report.ts";
import type { NarrativeSection } from "#lib/utils/class-narrative-sections.ts";

export const MONTH_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;
export const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export const monthOf = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;

// A month from the address, or this month when it is missing or wrong.
export const readMonth = (value: string | null, now: Date = new Date()) => {
  const current = monthOf(now);
  return value !== null && MONTH_PATTERN.test(value) && value <= current ? value : current;
};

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
  status === ClassReportStatus.APPROVED
    ? BadgeTone.SUCCESS
    : status === ClassReportStatus.REVISION_REQUESTED
      ? BadgeTone.WARNING
      : status === ClassReportStatus.COORDINATOR_REVIEW || status === ClassReportStatus.DIRECTOR_REVIEW
        ? BadgeTone.INFO
        : BadgeTone.NEUTRAL;

// The stage a report waits at, which the reviewer of that stage decides; none while it is written or approved.
export const stageOfStatus = (status: ClassReportStatus): ClassReportStage | null =>
  status === ClassReportStatus.COORDINATOR_REVIEW ? ClassReportStage.COORDINATOR : status === ClassReportStatus.DIRECTOR_REVIEW ? ClassReportStage.DIRECTOR : null;

// The report is with the reviewers or done, so what it says cannot be changed.
export const isLocked = (status: ClassReportStatus) => status !== ClassReportStatus.DRAFT && status !== ClassReportStatus.REVISION_REQUESTED;

// Subjects (or activities) in the groups of the pillars of the philosophy of the school, in its order; the ones under no pillar last. A subject is the same
// subject in the monthly and the Mid Semester report, so both are grouped alike.
export function groupByPillar<T extends { subject: { pillar: ReportPillar | null } }>(items: readonly T[]): { pillar: ReportPillar | null; label: string; items: T[] }[] {
  const order: (ReportPillar | null)[] = [...Object.values(ReportPillar), null];
  return order.flatMap((pillar) => {
    const inGroup = items.filter((item) => item.subject.pillar === pillar);
    return inGroup.length === 0 ? [] : [{ pillar, label: pillar === null ? NO_PILLAR_LABEL : PILLAR_LABEL[pillar], items: inGroup }];
  });
}

// What a subject asks for in the editor, saying whose it is: the focus is for the class, the highlight (or the texts of an activity) for one student.
export type ReportGroup<T> = { key: string; label: string; items: T[] };

// The subjects of a report in the order a teacher wants them: the ones they write first, then the ones the homeroom teachers hold, then the rest under their pillars.
export function reportGroups<T extends { homeroom_held: boolean }>(items: readonly T[], mine: (item: T) => boolean, pillarOf: (item: T) => ReportPillar | null): ReportGroup<T>[] {
  const own = items.filter(mine);
  const rest = items.filter((item) => !mine(item));
  const held = rest.filter((item) => item.homeroom_held);
  const others = rest.filter((item) => !item.homeroom_held);
  const order: (ReportPillar | null)[] = [...Object.values(ReportPillar), null];
  const pillars = order.flatMap((pillar): ReportGroup<T>[] => {
    const inGroup = others.filter((item) => pillarOf(item) === pillar);
    return inGroup.length === 0 ? [] : [{ key: pillar ?? "none", label: pillar === null ? NO_PILLAR_LABEL : PILLAR_LABEL[pillar], items: inGroup }];
  });
  return [
    ...(own.length > 0 ? [{ key: "mine", label: YOURS_LABEL, items: own }] : []),
    ...(held.length > 0 ? [{ key: "homeroom", label: HOMEROOM_GROUP_LABEL, items: held }] : []),
    ...pillars,
  ];
}

export const REPORT_TRAIL_ID = "report-trail";
export const REPORT_PHOTOS_ID = "report-photos";
export const REPORT_FOCUS_ID = "report-focus-general";
export const REPORT_SUMMARY_ID = "report-summary-level";

// What the teacher of a subject has written of the class for the month: the focus and at least one objective.
export const sectionReady = (section: ReportSection) => section.focus.length > 0 && section.objectives.length > 0;

// Every objective has its id from the start, made here for a new one; the server keeps it, so a level can be marked before the first save.
export type ObjectiveDraft = { key: string; id: string; text: string };

export const draftObjectives = (objectives: readonly { id: string; text: string }[]): ObjectiveDraft[] => objectives.map((objective) => ({ key: objective.id, id: objective.id, text: objective.text }));

export const canAddObjective = (drafts: readonly ObjectiveDraft[]) => drafts.length < LIMITS.REPORT_OBJECTIVES_MAX;

// The body to save: blank objectives are dropped, as the server wants every one to have a text.
export const objectivesBody = (drafts: readonly ObjectiveDraft[]) => drafts.filter((draft) => draft.text.trim().length > 0).map((draft) => ({ id: draft.id, text: draft.text }));

// The level the student was marked at on the whole, which the words to put in are first looked for under; none when nothing is marked.
export function suggestedLevel(levels: Readonly<Record<string, number>>): number | null {
  const marked = Object.values(levels);
  return marked.length === 0 ? null : Math.min(3, Math.max(1, Math.round(marked.reduce((sum, level) => sum + level, 0) / marked.length)));
}

// A level is kept only for an objective the subject still has.
export const levelsBody = (subject: StudentReportSubject, levels: Record<string, number>) =>
  Object.fromEntries(subject.objectives.filter((objective) => levels[objective.id] !== undefined).map((objective) => [objective.id, levels[objective.id]!]));

// The cards beside the pages of the report, in the shape of the IEP's: the months to move between, the students to move between.
const NONE = StageLevel.NONE;

export const progressLevel = (progress: ReportProgress) => (progress === ReportProgress.DONE ? StageLevel.FULL : progress === ReportProgress.PARTIAL ? StageLevel.HALF : NONE);

// The twelve months up to this one or the one looked at, each marked with where the report of the month looked at stands.
// How far a report has come by its status alone, for the months that are not the one looked at: approved is whole, one with the reviewers or sent back is half.
export const statusLevel = (status: ClassReportStatus) => (status === ClassReportStatus.APPROVED ? StageLevel.FULL : status === ClassReportStatus.DRAFT ? NONE : StageLevel.HALF);

// What the card of months says of each month that has a report: how far it is written and the word under it, both from the progress of the class, so every
// month is as it stands and not only the one looked at. A month with none is open.
export type MonthStand = { stage: ReportRailStage; status: ClassReportStatus; narrative: NarrativeStatus | null };

const STAGE_LEVEL: Record<ReportRailStage, StageLevel> = { [ReportRailStage.NONE]: StageLevel.NONE, [ReportRailStage.HALF]: StageLevel.HALF, [ReportRailStage.FULL]: StageLevel.FULL };

// The months of the school year when they are known (a month chosen outside it is added), else the twelve months up to this one.
export function monthRailRows(selected: string, stands: ReadonlyMap<string, MonthStand> = new Map(), now: Date = new Date(), year: readonly string[] = []): MonthPanelRow[] {
  const last = [monthOf(now), selected].sort().at(-1)!;
  const months = year.length > 0 ? (year.includes(selected) ? [...year] : [...year, selected].sort()) : Array.from({ length: 12 }, (_, index) => shiftMonth(last, index - 11));
  return months.map((month) => {
    const stand = stands.get(month);
    // Once the report is sent on its way the report says where it stands; before that the narrative does.
    const word = stand ? (stand.narrative !== null && stand.status === ClassReportStatus.DRAFT ? NARRATIVE_STATUS_LABEL[stand.narrative] : STATUS_LABEL[stand.status]) : ClassReportText.OPEN;
    return { month, label: monthLabel(month), item: null, word, stages: [stand ? STAGE_LEVEL[stand.stage] : NONE], title: `${monthLabel(month)}: ${word}`, hasPlan: true };
  });
}

// How far one student is, over every subject and the homeroom part.
export function studentProgress(row: ReportOverview["students"][number]): ReportProgress {
  const all = [row.homeroom, ...Object.values(row.subjects)];
  return all.every((value) => value === ReportProgress.DONE) ? ReportProgress.DONE : all.every((value) => value === ReportProgress.EMPTY) ? ReportProgress.EMPTY : ReportProgress.PARTIAL;
}

// What is still to write for each student who is not done: the subjects and the homeroom parts, for the list that says why the report cannot be sent.
export function notReadyRows(overview: ReportOverview): { id: string; name: string; missing: string[] }[] {
  return overview.students
    .filter((row) => studentProgress(row) !== ReportProgress.DONE)
    .map((row) => ({
      id: row.id,
      name: row.full_name,
      missing: [...overview.subjects.filter((subject) => (row.subjects[subject.id] ?? ReportProgress.EMPTY) !== ReportProgress.DONE).map((subject) => subject.name), ...(row.homeroom !== ReportProgress.DONE ? [ClassReportText.HOMEROOM_PARTS] : [])],
    }));
}

// A subject of a student has something to write while the highlight is empty or an objective has no level.
export const subjectNeeds = (entry: Pick<StudentReportSubject, "highlight" | "objectives" | "levels">): boolean =>
  entry.highlight.trim() === "" || entry.objectives.some((objective) => entry.levels[objective.id] === undefined);

export function studentRailRows(overview: ReportOverview): MonthPanelRow[] {
  return overview.students.map((row) => {
    const word = PROGRESS_LABEL[studentProgress(row)];
    return {
      month: row.id,
      label: row.full_name,
      item: null,
      word,
      stages: [...overview.subjects.map((subject) => progressLevel(row.subjects[subject.id] ?? ReportProgress.EMPTY)), progressLevel(row.homeroom)],
      title: `${row.full_name}: ${word}`,
      hasPlan: true,
    };
  });
}

export const reportSectionId = (subjectId: string) => `report-subject-${subjectId}`;
export const homeroomSectionId = (field: ReportHomeroomField) => `report-home-${field}`;

export const HOMEROOM_LABEL: Record<ReportHomeroomField, ClassReportText> = {
  [ReportHomeroomField.HIGHLIGHTS]: ClassReportText.HIGHLIGHT,
  [ReportHomeroomField.AREAS_OF_GROWTH]: ClassReportText.AREAS_OF_GROWTH,
  [ReportHomeroomField.GOALS_NEXT_MONTH]: ClassReportText.GOALS_NEXT_MONTH,
  [ReportHomeroomField.CLASSROOM_SUPPORT]: ClassReportText.CLASSROOM_SUPPORT,
  [ReportHomeroomField.PARENTAL_SUPPORT]: ClassReportText.PARENTAL_SUPPORT,
  [ReportHomeroomField.CLOSING]: ClassReportText.CLOSING,
};

export const HOMEROOM_MAX: Record<ReportHomeroomField, number> = {
  [ReportHomeroomField.HIGHLIGHTS]: LIMITS.REPORT_TEXT_MAX,
  [ReportHomeroomField.AREAS_OF_GROWTH]: LIMITS.REPORT_TEXT_MAX,
  [ReportHomeroomField.GOALS_NEXT_MONTH]: LIMITS.REPORT_TEXT_MAX,
  [ReportHomeroomField.CLASSROOM_SUPPORT]: LIMITS.REPORT_TEXT_MAX,
  [ReportHomeroomField.PARENTAL_SUPPORT]: LIMITS.REPORT_TEXT_MAX,
  [ReportHomeroomField.CLOSING]: LIMITS.REPORT_CLOSING_MAX,
};

// The sections of the document of a student, for the card of sections beside it: each subject, then each part of the homeroom teacher.
export function reportSectionItems(student: StudentReport, reviews = 0): SectionItem[] {
  const subjects: [string, string, boolean][] = student.subjects.map((entry) => [reportSectionId(entry.subject.id), entry.subject.name, entry.highlight.trim().length > 0 || Object.keys(entry.levels).length > 0]);
  const home: [string, string, boolean][] = Object.values(ReportHomeroomField).map((field) => [homeroomSectionId(field), HOMEROOM_LABEL[field], student[field].trim().length > 0]);
  const closing: [string, string, boolean][] = [[REPORT_PHOTOS_ID, ClassReportText.PHOTOS, student.photos.length > 0], [REPORT_TRAIL_ID, ReportReviewText.TRAIL, reviews > 0]];
  return [...subjects, ...home, ...closing].map(([id, label, filled], index) => ({ id, number: index + 1, label, filled }));
}

// One student's report follows the narrative: the shared focus, this student's homeroom level, then the subjects, then the photos, which every student
// needs before the report is sent (a red dot while there is none). The trail is in the review panel beside it.
export function reportStudentSections(student: StudentReport): NarrativeSection[] {
  const base = { own: false, done: true, started: true, writer: "", plain: true };
  const photos = student.photos.length;
  return [
    { ...base, key: REPORT_FOCUS_ID, label: ClassReportText.LEARNING_FOCUS, group: ClassNarrativeText.SUMMARY_TITLE },
    ...(student.summary_level === null ? [] : [
      { ...base, key: REPORT_SUMMARY_ID, label: `${ClassNarrativeText.LEVEL} ${student.summary_level}`, group: ClassNarrativeText.SUMMARY_TITLE },
      ...SUMMARY_PARTS.map((part) => {
        const field = ({ highlights: ReportHomeroomField.HIGHLIGHTS, accomplishments: ReportHomeroomField.HIGHLIGHTS, areas_of_growth: ReportHomeroomField.AREAS_OF_GROWTH, goals_next_month: ReportHomeroomField.GOALS_NEXT_MONTH, classroom_support: ReportHomeroomField.CLASSROOM_SUPPORT, parental_support: ReportHomeroomField.PARENTAL_SUPPORT, closing: ReportHomeroomField.CLOSING } as Record<string, ReportHomeroomField>)[part]!;
        return { ...base, key: `${REPORT_SUMMARY_ID}:${part}`, label: NARRATIVE_PART_LABEL[part], group: `${ClassNarrativeText.LEVEL} ${student.summary_level}`, done: student[field].trim().length > 0 };
      }),
    ]),
    ...[...student.subjects].sort((a, b) => a.subject.name.localeCompare(b.subject.name)).map((entry) => ({ ...base, key: reportSectionId(entry.subject.id), label: entry.subject.name, done: Object.keys(entry.levels).length > 0 })),
    { ...base, key: REPORT_PHOTOS_ID, label: ClassReportText.PHOTOS, group: ClassReportText.REPORT, count: photos, ...(photos === 0 ? { missing: StudentReportText.PHOTO_REQUIRED } : {}) },
  ];
}

// The tone of each level of a scale, from the first steps to the top.
const LEVEL_TONE: readonly BadgeTone[] = [BadgeTone.NEUTRAL, BadgeTone.INFO, BadgeTone.SUCCESS];

// The levels of a scale in one line: "1 Exploring · 2 Emerging · 3 Thriving".
export const scaleLegend = (scale: ReportScale) => SCALE_LEVEL_NAMES[scale].map((name, index) => `${index + 1} ${name}`).join(" · ");

// The objectives of a subject as a numbered list, each with the level the student reached, if one is marked.
export function objectiveRows(entry: Pick<StudentReportSubject, "objectives" | "levels" | "scale">): { id: string; code: string; text: string; level: { label: string; tone: BadgeTone } | null }[] {
  return entry.objectives.map((objective, index) => {
    const level = entry.levels[objective.id];
    return { id: objective.id, code: `O${index + 1}`, text: objective.text, level: level ? { label: `${level} ${SCALE_LEVEL_NAMES[entry.scale][level - 1]}`, tone: LEVEL_TONE[level - 1]! } : null };
  });
}

// The columns of the table of objectives of a subject: the objective, then a column for each level of its scale.
export const levelColumns = (scale: ReportScale): TableColumn[] => [
  { key: "objective", label: ClassReportText.OBJECTIVE },
  ...SCALE_LEVEL_NAMES[scale].map((name, index) => ({ key: String(index + 1), label: name, align: TableAlignment.CENTER })),
];

// ---- The queue of a reviewer

export const QUEUE_COLUMNS: readonly TableColumn[] = [
  { key: "class", label: ClassReportQueueText.CLASS },
  { key: "month", label: ClassReportQueueText.MONTH },
  { key: "status", label: ClassReportQueueText.STATUS },
  { key: "updated", label: ClassReportQueueText.UPDATED },
];

export const QUEUE_LABEL: Record<ClassReportQueue, ClassReportQueueText> = {
  [ClassReportQueue.AWAITING]: ClassReportQueueText.AWAITING,
  [ClassReportQueue.REVISION_REQUESTED]: ClassReportQueueText.REVISION_REQUESTED,
  [ClassReportQueue.APPROVED]: ClassReportQueueText.APPROVED,
  [ClassReportQueue.ALL]: ClassReportQueueText.ALL,
};

export const QUEUE_EMPTY: Record<ClassReportQueue, ClassReportQueueText> = {
  [ClassReportQueue.AWAITING]: ClassReportQueueText.EMPTY_AWAITING,
  [ClassReportQueue.REVISION_REQUESTED]: ClassReportQueueText.EMPTY_REVISION_REQUESTED,
  [ClassReportQueue.APPROVED]: ClassReportQueueText.EMPTY_APPROVED,
  [ClassReportQueue.ALL]: ClassReportQueueText.EMPTY_ALL,
};

export const QUEUE_TABS = Object.values(ClassReportQueue).map((value) => ({ value, label: QUEUE_LABEL[value] }));

export const QUEUE_STAGE_LABEL: Record<ClassReportQueueStage, ClassReportQueueText> = {
  [ClassReportQueueStage.COORDINATOR]: ClassReportQueueText.STAGE_COORDINATOR,
  [ClassReportQueueStage.DIRECTOR]: ClassReportQueueText.STAGE_DIRECTOR,
};

// The reviews the person holds: the coordinator's by managing the reports, the principal's by approving them.
export const queueStages = (permissions: readonly string[]): ClassReportQueueStage[] => [
  ...(permissions.includes(Permission.REPORT_MANAGE) ? [ClassReportQueueStage.COORDINATOR] : []),
  ...(permissions.includes(Permission.REPORT_APPROVE) ? [ClassReportQueueStage.DIRECTOR] : []),
];

// How many students are done, in progress and not started for one part of a report, and the first one still to write (or the first of all).
export function progressCounts(rows: readonly { id: string; name: string; state: ReportProgress }[]): { done: number; partial: number; empty: number; total: number; openStudentId: string | null; openStudentName: string } {
  const count = (wanted: ReportProgress) => rows.filter((row) => row.state === wanted).length;
  const open = rows.find((row) => row.state !== ReportProgress.DONE) ?? rows[0];
  return { done: count(ReportProgress.DONE), partial: count(ReportProgress.PARTIAL), empty: count(ReportProgress.EMPTY), total: rows.length, openStudentId: open?.id ?? null, openStudentName: open?.name ?? "" };
}

export const writtenSentence = (done: number, total: number): string => `${done} of ${total} ${total === 1 ? "student" : "students"} written`;

// The two letters on the chip of a writer.
export const writerInitials = (name: string): string =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("");

// How far the class is on one subject of the month.
export const reportSubjectProgress = (overview: ReportOverview, subjectId: string) => progressCounts(overview.students.map((row) => ({ id: row.id, name: row.full_name, state: row.subjects[subjectId] ?? ReportProgress.EMPTY })));

// The writers a card names: the first few, and how many more there are, which a count opens in full.
export function visibleWriters<T>(writers: readonly T[], max = 2): { shown: T[]; rest: T[] } {
  return writers.length <= max + 1 ? { shown: [...writers], rest: [] } : { shown: writers.slice(0, max), rest: writers.slice(max) };
}

export const MANY_SUBJECTS = 12;

// Which groups of subjects are open at first: what the person writes and what Homeroom holds always, the pillars unless there are many subjects.
export function defaultOpenGroups(groups: readonly { key: string; items: readonly unknown[] }[]): Record<string, boolean> {
  const total = groups.reduce((sum, group) => sum + group.items.length, 0);
  return Object.fromEntries(groups.map((group) => [group.key, group.key === "mine" || group.key === "homeroom" || total <= MANY_SUBJECTS]));
}
