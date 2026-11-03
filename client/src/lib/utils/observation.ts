import {
  FedcRatingLabel,
  InstrumentColumnLabel,
  InstrumentText,
  ObservationColumnLabel,
  ObservationStatusLabel,
  ObservationText,
} from "#lib/constants/copy.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { FedcRating, ObservationStatus, OPEN_STATUSES, type ObservationType } from "#lib/constants/observation.ts";
import type { TableColumn } from "#lib/constants/ui.ts";
import {
  fedcBodySchema,
  type AnswersBody,
  type DefinitionBody,
  type FedcBody,
  type FedcResult,
  type ObservationAssignment,
  type ObservationDefinition,
} from "#lib/validation/observation.ts";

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

// ---- Instrument form

export type InstrumentForm = { key: string; title: string; body: string };

export const emptyInstrumentForm = (): InstrumentForm => ({ key: "", title: "", body: "" });

export type InstrumentErrors = { key?: string; title?: string; body?: string };

// The same rules as the server. Parsing happens here, so the person sees where the JSON is wrong.
export function parseInstrumentBody(text: string): { body: FedcBody } | { error: string } {
  if (text.length > LIMITS.OBSERVATION_JSON_MAX) return { error: InstrumentText.BODY_TOO_LONG };
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { error: InstrumentText.BODY_INVALID };
  }
  const parsed = fedcBodySchema.safeParse(json);
  return parsed.success ? { body: parsed.data } : { error: parsed.error.issues[0]?.message ?? InstrumentText.BODY_SHAPE };
}

export function instrumentErrors(form: InstrumentForm): InstrumentErrors {
  const errors: InstrumentErrors = {};
  if (form.key.trim() === "" || form.key.length > LIMITS.OBSERVATION_KEY_MAX) errors.key = InstrumentText.KEY_REQUIRED;
  if (form.title.trim() === "" || form.title.length > LIMITS.OBSERVATION_TITLE_MAX) errors.title = InstrumentText.TITLE_REQUIRED;
  const body = parseInstrumentBody(form.body);
  if ("error" in body) errors.body = body.error;
  return errors;
}

export const hasInstrumentErrors = (errors: InstrumentErrors) => Object.keys(errors).length > 0;

export function toDefinitionBody(form: InstrumentForm, type: ObservationType): DefinitionBody | null {
  const body = parseInstrumentBody(form.body);
  return "body" in body ? { key: form.key.trim(), type, title: form.title.trim(), body: body.body } : null;
}

// ---- FEDC answers

export type RatingMap = Record<string, FedcRating | undefined>;

export const ratingsOf = (result: FedcResult | null): RatingMap =>
  Object.fromEntries(Object.entries(result?.responses ?? {}).map(([itemId, answer]) => [itemId, answer.rating]));

export const answeredCount = (ratings: RatingMap) => Object.values(ratings).filter((rating) => rating !== undefined).length;

export const toAnswers = (ratings: RatingMap): AnswersBody["responses"] =>
  Object.entries(ratings).flatMap(([item_id, rating]) => (rating === undefined ? [] : [{ item_id, rating }]));

export const isComplete = (body: FedcBody, ratings: RatingMap) => body.milestones.every((milestone) => milestone.items.every((item) => ratings[item.id] !== undefined));
