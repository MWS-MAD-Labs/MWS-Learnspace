import type { IepAttachmentType, Prisma } from "../generated/prisma/client";
import { IepEvidenceState } from "../constants/iep";
import { formatIsoDate } from "../utils/date";

type Person = { person_id: string; name: string; email: string };

export type IepEvidenceGoalResponse = {
  id: string;
  number: number;
  // Its number in the Plan IEP (1.1); null for a goal that follows no short term goal.
  short_goal_number: string | null;
  lifecycle_version: number;
  goal_text: string;
  strategy_support: string;
  owners: Person[];
  // Whether the caller may write this goal's entry.
  can_write: boolean;
};

export type IepEvidenceEntryResponse = {
  id: string;
  goal_id: string;
  goal_text: string;
  goal_version: number;
  goal_lifecycle_version: number;
  score: number;
  achievement_confirmed: boolean;
  strategy_support: string;
  response_outcome: string;
  author: string;
  updated_at: string;
};

// A private file of the week. Its place in storage is never part of it.
export type IepAttachmentResponse = {
  id: string;
  name: string;
  content_type: IepAttachmentType;
  size_bytes: number;
  created_at: string;
  uploaded_by: string;
  // The caller may take it away: the week is a draft and the caller writes for the student.
  can_delete: boolean;
};

// The week as one version of it kept it: the notes of the week and the entry of each goal with the words of the goal then.
export type IepEvidenceVersionSnapshot = {
  strengths: string;
  challenges: string;
  special_note: string | null;
  home_school_points: string[];
  entries: { goal_id: string; goal_text: string; score: number; achievement_confirmed: boolean; strategy_support: string; response_outcome: string }[];
};

export type IepEvidenceVersionItem = { version_number: number; action: "SAVED" | "SUBMITTED" | "RESTORED"; author: string; created_at: string; entry_count: number };

export type IepEvidenceVersionResponse = IepEvidenceVersionItem & { snapshot: IepEvidenceVersionSnapshot };

export type IepEvidenceResponse = {
  plan_id: string;
  student: { id: string; nis: string | null; full_name: string };
  week_starting: string;
  state: IepEvidenceState;
  // 0 until the first save.
  version: number;
  submitted_at: string | null;
  // The active goals a week can be written against.
  goals: IepEvidenceGoalResponse[];
  entries: IepEvidenceEntryResponse[];
  // Written once for the whole week.
  strengths: string;
  challenges: string;
  special_note: string | null;
  home_school_points: string[];
  // Written in the last week of the month, for the monthly report.
  month_observation: string;
  month_recommendations: string[];
  // True for the last week of the month, which also asks for the two above before it is submitted.
  last_week_of_month: boolean;
  attachments: IepAttachmentResponse[];
  // True when every day of the week is a school holiday: nothing can be written.
  no_school: boolean;
  holiday_names: string[];
  // Open for writing: the caller may write at least one goal and the week is not submitted.
  can_write: boolean;
  can_manage: boolean;
  // Where the coordinator's review of the week stands, null before it is sent; the words asked to put right while it waits for the teacher.
  review_status: "IN_REVIEW" | "APPROVED" | "REVISION_REQUESTED" | null;
  review_note: string | null;
  // While the week is in review: whether the caller decides on it, and whether nobody set as a reviewer can.
  can_review: boolean;
  review_blocked: boolean;
};

export type IepEvidenceWeekItem = {
  week_starting: string;
  state: IepEvidenceState;
  version: number;
  entry_count: number;
  submitted_at: string | null;
};

export type IepEvidenceWeeksResponse = {
  // Every week of the plan, first to last, with how it stands.
  items: IepEvidenceWeekItem[];
  // Which of them have no school.
  no_school_weeks: string[];
};

export const evidenceInclude = {
  author: { select: { email: true } },
  entries: {
    orderBy: { created_at: "asc" },
    include: { goal_version: { select: { version: true, goal_text: true } }, author: { select: { email: true } } },
  },
  attachments: { orderBy: { created_at: "asc" }, include: { uploaded_by: { select: { email: true } } } },
} as const satisfies Prisma.IepWeeklyEvidenceInclude;

export type EvidenceRow = Prisma.IepWeeklyEvidenceGetPayload<{ include: typeof evidenceInclude }>;

export const toAttachmentResponse = (row: EvidenceRow["attachments"][number], canDelete: boolean): IepAttachmentResponse => ({
  id: row.id,
  name: row.original_name,
  content_type: row.content_type,
  size_bytes: row.size_bytes,
  created_at: row.created_at.toISOString(),
  uploaded_by: row.uploaded_by.email,
  can_delete: canDelete,
});

export const toEntryResponse = (entry: EvidenceRow["entries"][number]): IepEvidenceEntryResponse => ({
  id: entry.id,
  goal_id: entry.goal_id,
  goal_text: entry.goal_version.goal_text,
  goal_version: entry.goal_version.version,
  goal_lifecycle_version: entry.goal_lifecycle_version,
  score: entry.score,
  achievement_confirmed: entry.achievement_confirmed,
  strategy_support: entry.strategy_support,
  response_outcome: entry.response_outcome,
  author: entry.author.email,
  updated_at: entry.updated_at.toISOString(),
});

export const evidenceStateOf = (evidence: { status: "DRAFT" | "SUBMITTED" } | null): IepEvidenceState =>
  evidence === null ? IepEvidenceState.NOT_STARTED : evidence.status === "SUBMITTED" ? IepEvidenceState.SUBMITTED : IepEvidenceState.DRAFT;

export const toWeekItem = (row: { week_starting: Date; status: "DRAFT" | "SUBMITTED"; version: number; submitted_at: Date | null; _count: { entries: number } }): IepEvidenceWeekItem => ({
  week_starting: formatIsoDate(row.week_starting),
  state: evidenceStateOf(row),
  version: row.version,
  entry_count: row._count.entries,
  submitted_at: row.submitted_at?.toISOString() ?? null,
});
