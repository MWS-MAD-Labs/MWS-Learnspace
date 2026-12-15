import {
  FedcRatingLabel,
  InstrumentColumnLabel,
  InstrumentText,
  ObservationColumnLabel,
  ObservationStatusLabel,
  ObservationText,
} from "#lib/constants/copy.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { weekdayDateLabel } from "./school-date.ts";
import { FedcRating, ObservationStatus, OPEN_STATUSES, type ObservationType } from "#lib/constants/observation.ts";
import { BadgeTone, type TableColumn } from "#lib/constants/ui.ts";
import {
  fedcBodySchema,
  type AnswersBody,
  type DefinitionBody,
  type FedcBody,
  type FedcResult,
  type ObservationAssignment,
  type ObservationDefinition,
} from "#lib/validation/observation.ts";

// The dot of a status: not started grey, under way blue, done green, cancelled red. Yellow is kept for what needs a look.
export const STATUS_TONE: Record<ObservationStatus, BadgeTone> = {
  [ObservationStatus.PENDING]: BadgeTone.NEUTRAL,
  [ObservationStatus.IN_PROGRESS]: BadgeTone.INFO,
  [ObservationStatus.COMPLETED]: BadgeTone.SUCCESS,
  [ObservationStatus.CANCELLED]: BadgeTone.DANGER,
};

// An open observation past its due date is red; any other due date is plain.
export const dueTone = (due: string, status: ObservationStatus, today: string) => (isOpen(status) && due < today ? BadgeTone.DANGER : BadgeTone.NEUTRAL);

// Blue while questions are left, green once every one is answered.
export const progressTone = (answered: number, total: number) => (total > 0 && answered === total ? BadgeTone.SUCCESS : BadgeTone.INFO);

export const instrumentTone = (published: boolean) => (published ? BadgeTone.SUCCESS : BadgeTone.WARNING);

export const STATUS_LABEL: Record<ObservationStatus, ObservationStatusLabel> = {
  [ObservationStatus.PENDING]: ObservationStatusLabel.PENDING,
  [ObservationStatus.IN_PROGRESS]: ObservationStatusLabel.IN_PROGRESS,
  [ObservationStatus.COMPLETED]: ObservationStatusLabel.COMPLETED,
  [ObservationStatus.CANCELLED]: ObservationStatusLabel.CANCELLED,
};

export const RATING_LABEL: Record<FedcRating, FedcRatingLabel> = {
  [FedcRating.ALWAYS]: FedcRatingLabel.ALWAYS,
  [FedcRating.SOMETIMES]: FedcRatingLabel.SOMETIMES,
  [FedcRating.NEVER]: FedcRatingLabel.NEVER,
  [FedcRating.WITH_ASSISTANCE]: FedcRatingLabel.WITH_ASSISTANCE,
};

export const isOpen = (status: ObservationStatus) => OPEN_STATUSES.includes(status);

export enum ObservationColumn {
  STUDENT = "student",
  NIS = "nis",
  INSTRUMENT = "instrument",
  TEACHER = "teacher",
  DUE = "due",
  STATUS = "status",
  ACTIONS = "actions",
}

export const OBSERVATION_COLUMNS: readonly TableColumn[] = [
  { key: ObservationColumn.STUDENT, label: ObservationColumnLabel.STUDENT },
  { key: ObservationColumn.NIS, label: ObservationColumnLabel.NIS },
  { key: ObservationColumn.INSTRUMENT, label: ObservationColumnLabel.INSTRUMENT },
  { key: ObservationColumn.TEACHER, label: ObservationColumnLabel.TEACHER },
  { key: ObservationColumn.DUE, label: ObservationColumnLabel.DUE },
  { key: ObservationColumn.STATUS, label: ObservationColumnLabel.STATUS },
  { key: ObservationColumn.ACTIONS, label: ObservationColumnLabel.ACTIONS },
];

const EMPTY = "-";

// Text cells, one value each. The student name, status and actions are drawn by the table.
export function observationCell(item: ObservationAssignment, key: string): string {
  switch (key) {
    case ObservationColumn.NIS:
      return item.student.nis ?? EMPTY;
    case ObservationColumn.INSTRUMENT:
      return `${item.definition.title} v${item.definition.version}`;
    case ObservationColumn.TEACHER:
      return item.assigned_to.name;
    case ObservationColumn.DUE:
      return item.due_date;
    default:
      return "";
  }
}

export enum InstrumentColumn {
  TITLE = "title",
  KEY = "key",
  VERSION = "version",
  QUESTIONS = "questions",
  STATUS = "status",
  ACTIONS = "actions",
}

export const INSTRUMENT_COLUMNS: readonly TableColumn[] = [
  { key: InstrumentColumn.TITLE, label: InstrumentColumnLabel.TITLE },
  { key: InstrumentColumn.KEY, label: InstrumentColumnLabel.KEY },
  { key: InstrumentColumn.VERSION, label: InstrumentColumnLabel.VERSION },
  { key: InstrumentColumn.QUESTIONS, label: InstrumentColumnLabel.QUESTIONS },
  { key: InstrumentColumn.STATUS, label: InstrumentColumnLabel.STATUS },
  { key: InstrumentColumn.ACTIONS, label: InstrumentColumnLabel.ACTIONS },
];

export const questionCount = (body: FedcBody) => body.milestones.reduce((sum, milestone) => sum + milestone.items.length, 0);

export function instrumentCell(item: ObservationDefinition, key: string): string {
  switch (key) {
    case InstrumentColumn.TITLE:
      return item.title;
    case InstrumentColumn.KEY:
      return item.key;
    case InstrumentColumn.VERSION:
      return String(item.version);
    case InstrumentColumn.QUESTIONS:
      return String(questionCount(item.body));
    case InstrumentColumn.STATUS:
      return item.published ? InstrumentText.PUBLISHED : InstrumentText.DRAFT;
    default:
      return "";
  }
}

// Newest version of each key first, so what a manager works on is on top.
export const sortInstruments = (items: readonly ObservationDefinition[]) =>
  [...items].sort((left, right) => left.key.localeCompare(right.key) || right.version - left.version);

// ---- Assign form

export type AssignForm = { classId: string; studentId: string; teacherId: string; instrumentId: string; due: string; notes: string };

export const emptyAssignForm = (): AssignForm => ({ classId: "", studentId: "", teacherId: "", instrumentId: "", due: "", notes: "" });

export const assignProblem = (form: AssignForm, today: string): string | undefined => {
  if (!form.studentId || !form.teacherId || !form.instrumentId || !form.due) return ObservationText.PICK_ALL;
  if (form.due < today) return ObservationText.PAST_DUE;
  return undefined;
};

// The question before an observation is handed out: what, for whom, to whom, by when.
export const assignMessage = (instrument: string, student: string, teacher: string, due: string) =>
  `${instrument} ${ObservationText.ASSIGN_FOR} ${student} ${ObservationText.ASSIGN_TO} ${teacher}, ${ObservationText.ASSIGN_DUE} ${weekdayDateLabel(due)}. ${ObservationText.ASSIGN_EFFECT}`;

// ---- Instrument form

// A question keeps its id from one version to the next, so the scores of a milestone stay comparable. New ones get q1, q2...
export type QuestionForm = { uid: string; id: string; text: string };
export type MilestoneForm = { uid: string; id: number; title: string; questions: QuestionForm[] };
// editing: the draft being changed, or null when the form makes a new instrument or a new version.
export type InstrumentForm = { key: string; title: string; milestones: MilestoneForm[]; editing: string | null; keyLocked: boolean };

export type InstrumentErrors = {
  key?: string;
  title?: string;
  structure?: string;
  // Keyed by the uid of the milestone or question the message is for.
  milestones: Record<string, string>;
  questions: Record<string, string>;
};

let uidCounter = 0;
const nextUid = () => `u${++uidCounter}`;

const nextQuestionId = (milestones: readonly MilestoneForm[]) => {
  const used = milestones.flatMap((milestone) => milestone.questions.map((question) => /^q(\d+)$/.exec(question.id)?.[1])).filter((n): n is string => n !== undefined);
  return `q${Math.max(0, ...used.map(Number)) + 1}`;
};

const nextMilestoneId = (milestones: readonly MilestoneForm[]) => Math.max(0, ...milestones.map((milestone) => milestone.id)) + 1;

export const newQuestion = (milestones: readonly MilestoneForm[]): QuestionForm => ({ uid: nextUid(), id: nextQuestionId(milestones), text: "" });

export const newMilestone = (milestones: readonly MilestoneForm[]): MilestoneForm => {
  const id = nextMilestoneId(milestones);
  return { uid: nextUid(), id, title: "", questions: [newQuestion(milestones)] };
};

export const emptyInstrumentForm = (): InstrumentForm => ({ key: "", title: "", milestones: [newMilestone([])], editing: null, keyLocked: false });

// The form of an instrument that exists: to change a draft, or to make the next version of its key.
export function fromDefinition(item: ObservationDefinition, mode: "edit" | "version"): InstrumentForm {
  return {
    key: item.key,
    title: item.title,
    editing: mode === "edit" ? item.id : null,
    keyLocked: true,
    milestones: item.body.milestones.map((milestone) => ({
      uid: nextUid(),
      id: milestone.id,
      title: milestone.title,
      questions: milestone.items.map((question) => ({ uid: nextUid(), id: question.id, text: question.text })),
    })),
  };
}

export function instrumentErrors(form: InstrumentForm): InstrumentErrors {
  const errors: InstrumentErrors = { milestones: {}, questions: {} };
  if (form.key.trim() === "" || form.key.length > LIMITS.OBSERVATION_KEY_MAX) errors.key = InstrumentText.KEY_REQUIRED;
  if (form.title.trim() === "" || form.title.length > LIMITS.OBSERVATION_TITLE_MAX) errors.title = InstrumentText.TITLE_REQUIRED;
  if (form.milestones.length === 0) errors.structure = InstrumentText.NO_MILESTONES;
  if (form.milestones.length > LIMITS.OBSERVATION_MILESTONES_MAX) errors.structure = InstrumentText.TOO_MANY_MILESTONES;
  for (const milestone of form.milestones) {
    if (milestone.title.trim() === "" || milestone.title.length > LIMITS.OBSERVATION_MILESTONE_TITLE_MAX) errors.milestones[milestone.uid] = InstrumentText.MILESTONE_REQUIRED;
    if (milestone.questions.length === 0) errors.milestones[milestone.uid] = InstrumentText.NO_QUESTIONS;
    if (milestone.questions.length > LIMITS.OBSERVATION_ITEMS_PER_MILESTONE_MAX) errors.milestones[milestone.uid] = InstrumentText.TOO_MANY_QUESTIONS;
    for (const question of milestone.questions) {
      if (question.text.trim() === "" || question.text.length > LIMITS.OBSERVATION_ITEM_TEXT_MAX) errors.questions[question.uid] = InstrumentText.QUESTION_REQUIRED;
    }
  }
  return errors;
}

export const hasInstrumentErrors = (errors: InstrumentErrors) =>
  errors.key !== undefined || errors.title !== undefined || errors.structure !== undefined || Object.keys(errors.milestones).length > 0 || Object.keys(errors.questions).length > 0;

// The numbers ("1.2") follow the order on screen; the ids do not, so moving a question never changes what its answers mean.
export function toFedcBody(form: InstrumentForm): FedcBody | null {
  const body = {
    milestones: form.milestones.map((milestone, index) => ({
      id: milestone.id,
      title: milestone.title.trim(),
      items: milestone.questions.map((question, position) => ({ id: question.id, number: `${index + 1}.${position + 1}`, text: question.text.trim() })),
    })),
  };
  const parsed = fedcBodySchema.safeParse(body);
  return parsed.success ? parsed.data : null;
}

export function toDefinitionBody(form: InstrumentForm, type: ObservationType): DefinitionBody | null {
  const body = toFedcBody(form);
  return body ? { key: form.key.trim(), type, title: form.title.trim(), body } : null;
}

// Moves the item at index by one place, or leaves the list as it is at either end.
export function moved<T>(items: readonly T[], index: number, direction: -1 | 1): T[] {
  const target = index + direction;
  if (index < 0 || index >= items.length || target < 0 || target >= items.length) return [...items];
  const copy = [...items];
  [copy[index], copy[target]] = [copy[target]!, copy[index]!];
  return copy;
}

// ---- FEDC answers

export type RatingMap = Record<string, FedcRating | undefined>;

export const ratingsOf = (result: FedcResult | null): RatingMap =>
  Object.fromEntries(Object.entries(result?.responses ?? {}).map(([itemId, answer]) => [itemId, answer.rating]));

export const answeredCount = (ratings: RatingMap) => Object.values(ratings).filter((rating) => rating !== undefined).length;

export const toAnswers = (ratings: RatingMap): AnswersBody["responses"] =>
  Object.entries(ratings).flatMap(([item_id, rating]) => (rating === undefined ? [] : [{ item_id, rating }]));

export const isComplete = (body: FedcBody, ratings: RatingMap) => body.milestones.every((milestone) => milestone.items.every((item) => ratings[item.id] !== undefined));
