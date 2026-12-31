import { IepEvidenceState } from "#lib/constants/iep.ts";
import type { Evidence, EvidenceEntry, EvidenceGoal, EvidenceWeeks } from "#lib/validation/iep-evidence.ts";
import { IEP_STUDENT_ID, GOAL_ID, TEACHER } from "./iep-fixtures.ts";

export const SECOND_GOAL_ID = "9a1e0000-0000-4000-8000-000000000002";
export const ENTRY_ID = "e7a10000-0000-4000-8000-000000000001";
// 5 November 2026 is a Thursday, so the week starts on Monday 2 November.
export const THIS_WEEK = "2026-11-02";
export const LAST_WEEK = "2026-10-26";

export const evidenceGoal = (over: Partial<EvidenceGoal> = {}): EvidenceGoal => ({
  id: GOAL_ID,
  number: 1,
  short_goal_number: null,
  lifecycle_version: 1,
  goal_text: "Greets a classmate by name",
  strategy_support: "Picture cards at the door",
  owners: [TEACHER],
  can_write: true,
  ...over,
});

export const evidenceEntry = (over: Partial<EvidenceEntry> = {}): EvidenceEntry => ({
  id: ENTRY_ID,
  goal_id: GOAL_ID,
  goal_text: "Greets a classmate by name",
  goal_version: 1,
  goal_lifecycle_version: 1,
  score: 3,
  achievement_confirmed: false,
  strategy_support: "Picture cards at the door",
  response_outcome: "Greeted two classmates with a prompt",
  author: "sari@millennia21.id",
  updated_at: "2026-11-03T02:00:00.000Z",
  ...over,
});

export const evidenceWeek = (over: Partial<Evidence> = {}): Evidence => ({
  student: { id: IEP_STUDENT_ID, nis: "2400001", full_name: "Alya Putri" },
  week_starting: THIS_WEEK,
  state: IepEvidenceState.NOT_STARTED,
  version: 0,
  submitted_at: null,
  goals: [evidenceGoal()],
  entries: [],
  strengths: "",
  challenges: "",
  special_note: null,
  home_school_points: [],
  month_observation: "",
  month_recommendations: [],
  last_week_of_month: false,
  attachments: [],
  no_school: false,
  holiday_names: [],
  can_write: true,
  can_manage: false,
  review_status: null,
  review_note: null,
  can_review: false,
  review_blocked: false,
  ...over,
});

export const evidenceWeeks = (items: EvidenceWeeks["items"] = [], noSchool: string[] = []): EvidenceWeeks => ({
  items,
  no_school_weeks: noSchool,
});
