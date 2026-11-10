import type { Prisma } from "../generated/prisma/client";
import { IepEvidenceState } from "../constants/iep";
import { formatIsoDate } from "../utils/date";

type Person = { person_id: string; name: string; email: string };

export type IepEvidenceGoalResponse = {
  id: string;
  lifecycle_version: number;
  goal_text: string;
  strategy_support: string;
  success_criteria: string;
  owners: Person[];
  // The goal's period overlaps the week; only a goal in effect can get an entry.
  in_effect: boolean;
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
  strengths: string;
  support_needs: string;
  home_school_connection: string;
  activity: string | null;
  setting: string | null;
  frequency: string | null;
  author: string;
  updated_at: string;
};

export type IepEvidenceResponse = {
  student: { id: string; nis: string | null; full_name: string };
  week_starting: string;
  state: IepEvidenceState;
  // 0 until the first save.
  version: number;
  submitted_at: string | null;
  // The active goals a week can be written against.
  goals: IepEvidenceGoalResponse[];
  entries: IepEvidenceEntryResponse[];
  // True when every day of the week is a school holiday: nothing can be written.
  no_school: boolean;
  holiday_names: string[];
  // Open for writing: the caller may write at least one goal and the week is not submitted.
  can_write: boolean;
  can_manage: boolean;
};

export type IepEvidenceWeekItem = {
  week_starting: string;
  state: IepEvidenceState;
  version: number;
  entry_count: number;
  submitted_at: string | null;
};

export type IepEvidenceWeeksResponse = {
  items: IepEvidenceWeekItem[];
  paging: { page: number; size: number; total: number; total_pages: number };
  // Which of the recent weeks have no school, so a picker can say so before one is opened.
  no_school_weeks: string[];
};

export const evidenceInclude = {
  author: { select: { email: true } },
  entries: {
    orderBy: { created_at: "asc" },
    include: { goal_version: { select: { version: true, goal_text: true } }, author: { select: { email: true } } },
  },
} as const satisfies Prisma.IepWeeklyEvidenceInclude;

export type EvidenceRow = Prisma.IepWeeklyEvidenceGetPayload<{ include: typeof evidenceInclude }>;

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
  strengths: entry.strengths,
  support_needs: entry.support_needs,
  home_school_connection: entry.home_school_connection,
  activity: entry.activity,
  setting: entry.setting,
  frequency: entry.frequency,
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
