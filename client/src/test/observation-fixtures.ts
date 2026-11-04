import { FedcRating, ObservationAction, ObservationStatus, ObservationType } from "#lib/constants/observation.ts";
import type {
  FedcBody,
  FedcResult,
  ObservationAssignment,
  ObservationAuditItem,
  ObservationDefinition,
  ObservationDetail,
  ObservationHistoryItem,
  ObservationSummary,
} from "#lib/validation/observation.ts";

export const ASSIGNMENT_ID = "0b5e0000-0000-4000-8000-000000000001";
export const OTHER_ASSIGNMENT_ID = "0b5e0000-0000-4000-8000-000000000002";
export const STUDENT_ID = "5d2c0000-0000-4000-8000-000000000001";
export const DEFINITION_ID = "0d3f0000-0000-4000-8000-000000000001";
export const TEACHER_PERSON_ID = "7a110000-0000-4000-8000-000000000001";

export const fedcBody = (): FedcBody => ({
  milestones: [
    { id: 1, title: "Regulation", items: [{ id: "a", number: "1.1", text: "Looks at the speaker" }, { id: "b", number: "1.2", text: "Stays calm" }] },
    { id: 2, title: "Engaging", items: [{ id: "c", number: "2.1", text: "Smiles back" }] },
  ],
});

export const definitionItem = (overrides: Partial<ObservationDefinition> = {}): ObservationDefinition => ({
  id: DEFINITION_ID,
  key: "fedc-sample",
  version: 1,
  type: ObservationType.FEDC,
  title: "FEDC Sample",
  body: fedcBody(),
  published: true,
  published_at: "2026-11-02T01:00:00.000Z",
  ...overrides,
});

export const assignmentItem = (overrides: Partial<ObservationAssignment> = {}): ObservationAssignment => ({
  id: ASSIGNMENT_ID,
  student: { id: STUDENT_ID, nis: "2400001", full_name: "Alya Putri" },
  definition: { id: DEFINITION_ID, key: "fedc-sample", version: 1, type: ObservationType.FEDC, title: "FEDC Sample" },
  assigned_to: { person_id: TEACHER_PERSON_ID, name: "Rina Teacher", email: "rina@millennia21.id" },
  due_date: "2026-11-20",
  notes: null,
  status: ObservationStatus.PENDING,
  completed_at: null,
  cancelled_at: null,
  cancellation_reason: null,
  created_at: "2026-11-02T01:00:00.000Z",
  ...overrides,
});

export const listOf = (items: ObservationAssignment[], paging: Partial<{ page: number; size: number; total: number; total_pages: number }> = {}) => ({
  items,
  paging: { page: 1, size: 10, total: items.length, total_pages: 1, ...paging },
});

export const fedcResult = (overrides: Partial<FedcResult> = {}): FedcResult => ({
  version: 1,
  observation_date: "2026-11-03",
  responses: { a: { rating: FedcRating.ALWAYS, score: 3 } },
  milestone_scores: { "1": 3, "2": 0 },
  total_score: 3,
  max_score: 9,
  notes: null,
  completed_at: null,
  ...overrides,
});

export const detailItem = (overrides: Partial<ObservationDetail> = {}): ObservationDetail => ({
  ...assignmentItem(),
  definition: { id: DEFINITION_ID, key: "fedc-sample", version: 1, type: ObservationType.FEDC, title: "FEDC Sample", body: fedcBody() },
  fedc: null,
  can_record: true,
  ...overrides,
});

export const historyItem = (overrides: Partial<ObservationHistoryItem> = {}): ObservationHistoryItem => ({
  assignment_id: ASSIGNMENT_ID,
  definition: { id: DEFINITION_ID, key: "fedc-sample", version: 1, type: ObservationType.FEDC, title: "FEDC Sample" },
  assigned_to: { person_id: TEACHER_PERSON_ID, name: "Rina Teacher", email: "rina@millennia21.id" },
  fedc: fedcResult({ total_score: 6, observation_date: "2026-11-03", completed_at: "2026-11-03T02:00:00.000Z" }),
  ...overrides,
});

export const auditItem = (overrides: Partial<ObservationAuditItem> = {}): ObservationAuditItem => ({
  changed_at: "2026-11-03T02:30:00.000Z",
  changed_by: "rina@millennia21.id",
  changed_by_name: null,
  action: ObservationAction.COMPLETED,
  assignment_id: ASSIGNMENT_ID,
  student: { id: STUDENT_ID, nis: "2400001", full_name: "Alya Putri" },
  definition: { title: "FEDC Sample", version: 1 },
  ...overrides,
});

export const auditOf = (items: ObservationAuditItem[], paging: Partial<{ page: number; size: number; total: number; total_pages: number }> = {}) => ({
  items,
  paging: { page: 1, size: 10, total: items.length, total_pages: 1, ...paging },
});

export const summaryTeacher = (overrides: Partial<ObservationSummary["teachers"][number]> = {}): ObservationSummary["teachers"][number] => ({
  person_id: "t-1",
  name: "Sari Se",
  email: "sari@millennia21.id",
  pending: 1,
  in_progress: 1,
  overdue: 1,
  completed: 0,
  ...overrides,
});

export const observationSummary = (overrides: Partial<ObservationSummary> = {}): ObservationSummary => ({
  by_status: { PENDING: 3, IN_PROGRESS: 2, COMPLETED: 5, CANCELLED: 1 },
  overdue: 2,
  due_this_week: 4,
  students_without_assignment: 6,
  teachers: [summaryTeacher(), summaryTeacher({ person_id: "t-2", name: "Budi Se", email: "budi@millennia21.id", pending: 2, in_progress: 1, overdue: 0, completed: 5 })],
  truncated: false,
  completed_per_week: [
    { week_start: "2026-09-14", completed: 0 },
    { week_start: "2026-09-21", completed: 1 },
    { week_start: "2026-09-28", completed: 0 },
    { week_start: "2026-10-05", completed: 2 },
    { week_start: "2026-10-12", completed: 0 },
    { week_start: "2026-10-19", completed: 1 },
    { week_start: "2026-10-26", completed: 1 },
    { week_start: "2026-11-02", completed: 0 },
  ],
  ...overrides,
});
