import type { FedcObservation, FedcRating, ObservationAction, ObservationDefinition, ObservationStatus, ObservationType, Prisma } from "../generated/prisma/client";
import { formatIsoDate } from "../utils/date";
import type { FedcDefinitionBody } from "../validation/observation-validation";

export const ASSIGNMENT_INCLUDE = {
  student: { select: { id: true, nis: true, full_name: true } },
  definition: { select: { id: true, key: true, version: true, type: true, title: true } },
} as const;

type AssignmentRow = Prisma.ObservationAssignmentGetPayload<{ include: typeof ASSIGNMENT_INCLUDE }>;

export type DefinitionResponse = {
  id: string;
  key: string;
  version: number;
  type: ObservationType;
  title: string;
  body: FedcDefinitionBody;
  published: boolean;
  published_at: string | null;
};

export type FedcObservationResponse = {
  version: number;
  observation_date: string;
  responses: Record<string, { rating: FedcRating; score: number }>;
  milestone_scores: Record<string, number>;
  total_score: number;
  max_score: number;
  notes: string | null;
  completed_at: string | null;
};

export type AssignmentResponse = {
  id: string;
  student: { id: string; nis: string | null; full_name: string };
  definition: { id: string; key: string; version: number; type: ObservationType; title: string };
  assigned_to: { person_id: string; name: string; email: string };
  due_date: string;
  notes: string | null;
  status: ObservationStatus;
  completed_at: string | null;
  cancelled_at: string | null;
  cancellation_reason: string | null;
  created_at: string;
};

// What the teacher needs to fill the form: the questions and the draft so far.
export type AssignmentDetailResponse = AssignmentResponse & {
  definition: AssignmentResponse["definition"] & { body: FedcDefinitionBody };
  fedc: FedcObservationResponse | null;
  // The user is the teacher it was assigned to, may record, and it is still open.
  can_record: boolean;
};

export type ObservationHistoryItem = {
  assignment_id: string;
  definition: AssignmentResponse["definition"];
  assigned_to: AssignmentResponse["assigned_to"];
  fedc: FedcObservationResponse;
};

export type ObservationAuditItem = {
  changed_at: string;
  changed_by: string;
  changed_by_name: string | null;
  action: ObservationAction;
  assignment_id: string;
  student: { id: string; nis: string | null; full_name: string };
  definition: { title: string; version: number };
};

export type ObservationAuditResponse = {
  items: ObservationAuditItem[];
  paging: { page: number; size: number; total: number; total_pages: number };
};

export type SupportTeacherResponse = { person_id: string; name: string; email: string };

export type ObservationChangeResponse = { action: ObservationAction; changed_by: string; changed_by_name: string | null; created_at: string };

export type AssignmentListResponse = {
  items: AssignmentResponse[];
  paging: { page: number; size: number; total: number; total_pages: number };
};

const iso = (date: Date | null) => (date ? date.toISOString() : null);

export const toDefinitionResponse = (row: ObservationDefinition): DefinitionResponse => ({
  id: row.id,
  key: row.key,
  version: row.version,
  type: row.type,
  title: row.title,
  body: row.body as FedcDefinitionBody,
  published: row.published_at !== null,
  published_at: iso(row.published_at),
});

export const toFedcResponse = (row: FedcObservation): FedcObservationResponse => ({
  version: row.version,
  observation_date: formatIsoDate(row.observation_date),
  responses: row.responses as FedcObservationResponse["responses"],
  milestone_scores: row.milestone_scores as FedcObservationResponse["milestone_scores"],
  total_score: row.total_score,
  max_score: row.max_score,
  notes: row.notes,
  completed_at: iso(row.completed_at),
});

export const toAssignmentResponse = (row: AssignmentRow): AssignmentResponse => ({
  id: row.id,
  student: row.student,
  definition: row.definition,
  assigned_to: { person_id: row.assigned_to_person_id, name: row.assigned_to_name, email: row.assigned_to_email },
  due_date: formatIsoDate(row.due_date),
  notes: row.notes,
  status: row.status,
  completed_at: iso(row.completed_at),
  cancelled_at: iso(row.cancelled_at),
  cancellation_reason: row.cancellation_reason,
  created_at: row.created_at.toISOString(),
});

// What a coordinator watches: how far the observations of the unit are, and who carries them.
export type ObservationSummaryTeacher = {
  person_id: string;
  name: string;
  email: string;
  pending: number;
  in_progress: number;
  overdue: number;
  completed: number;
};

// A week runs Monday to Sunday; week_start is its Monday.
export type ObservationWeekCount = { week_start: string; completed: number };

export type ObservationSummaryResponse = {
  by_status: Record<ObservationStatus, number>;
  // Open (waiting or in progress) with a due date before today.
  overdue: number;
  // Open and due from today up to a week ahead.
  due_this_week: number;
  // Students with a support teacher in reach who have no observation except cancelled ones.
  students_without_assignment: number;
  teachers: ObservationSummaryTeacher[];
  // More teachers than fit: the rest are left out, the busiest come first.
  truncated: boolean;
  // Observations completed in each of the last weeks, oldest first, empty weeks as zero.
  completed_per_week: ObservationWeekCount[];
};
