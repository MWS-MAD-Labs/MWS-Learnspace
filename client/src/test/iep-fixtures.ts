import { IepGoalReviewStatus, IepGoalStatus, IepOutstanding, IepPlanStatus, SpecialNeedType } from "#lib/constants/iep.ts";
import type { IepDesign, IepGoal, IepList, IepPlanInfo, IepProgress, IepStudent, IepVersion } from "#lib/validation/iep.ts";

export const IEP_STUDENT_ID = "5d2c0000-0000-4000-8000-000000000001";
export const GOAL_ID = "9a1e0000-0000-4000-8000-000000000001";
export const TEACHER = { person_id: "person-sari", name: "Sari Se", email: "sari@millennia21.id" };
export const OTHER_TEACHER = { person_id: "person-budi", name: "Budi Se", email: "budi@millennia21.id" };

export const iepVersion = (overrides: Partial<IepVersion> = {}): IepVersion => ({
  id: "7b3f0000-0000-4000-8000-000000000001",
  version: 1,
  goal_points: ["Greets a classmate by name"],
  strategy_points: ["Picture cards at the door"],
  short_goal: null,
  owners: [TEACHER],
  created_at: "2026-08-03T01:00:00.000Z",
  created_by: "sari@millennia21.id",
  ...overrides,
});

export const iepGoal = (overrides: Partial<IepGoal> = {}): IepGoal => ({
  id: GOAL_ID,
  number: 1,
  status: IepGoalStatus.ACTIVE,
  review_status: IepGoalReviewStatus.APPROVED,
  lifecycle_version: 1,
  achieved_at: null,
  can_delete: true,
  current: iepVersion(),
  history: [],
  ...overrides,
});

export const PLAN_ID = "4e7a0000-0000-4000-8000-000000000001";
export const iepPlanInfo = (overrides: Partial<IepPlanInfo> = {}): IepPlanInfo => ({ id: PLAN_ID, period_start: "2026-11-02", period_end: "2026-11-08", weeks: 1, copied_from_id: null, month: "2026-11", week_number: 1, days: 8, closing: [], ...overrides });

export const iepDesign = (overrides: Partial<IepDesign> = {}): IepDesign => ({
  plan: iepPlanInfo(),
  student: {
    id: IEP_STUDENT_ID,
    nis: "2400001",
    full_name: "Alya Putri",
    special_need_types: [SpecialNeedType.LEARNING, SpecialNeedType.SENSORY],
    learning_support_summary: "Uses visual prompts and short instructions.",
    classroom_accommodations: "Additional processing time.",
    class: { id: "7c1e0000-0000-4000-8000-000000000001", name: "Grade 1 Alpha" },
  },
  plan_status: IepPlanStatus.DRAFT,
  version: 1,
  goals: [iepGoal()],
  supports: [TEACHER, OTHER_TEACHER],
  can_write: true,
  can_manage: false,
  notes: [],
  open_note_count: 0,
  plan_iep_approved: true,
  plan_iep_semesters: [{ name: "Semester 1", start_date: "2026-07-13", end_date: "2026-12-18", approved: true }],
  ...overrides,
});

export const iepStudent = (overrides: Partial<IepStudent> = {}): IepStudent => ({
  plan: iepPlanInfo(),
  student: { id: IEP_STUDENT_ID, nis: "2400001", full_name: "Alya Putri" },
  class: { id: "7c1e0000-0000-4000-8000-000000000001", name: "Grade 1 Alpha" },
  plan_status: IepPlanStatus.DRAFT,
  plan_version: 1,
  open_note_count: 0,
  active_goal_count: 1,
  outstanding_actions: [IepOutstanding.NOT_READY],
  owners: ["Sari Se"],
  need_types: [SpecialNeedType.LEARNING, SpecialNeedType.SENSORY],
  support_teacher: "Sari Se",
  awaiting_review: 0,
  overdue_weeks: 0,
  updated_at: "2026-11-04T03:00:00.000Z",
  ...overrides,
});

export const iepList = (items: IepStudent[], paging: Partial<IepList["paging"]> = {}): IepList => ({
  items,
  paging: { page: 1, size: 10, total: items.length, total_pages: 1, ...paging },
});

export const GOAL_ID_TWO = "6c2d0000-0000-4000-8000-000000000002";

export const iepProgress = (overrides: Partial<IepProgress> = {}): IepProgress => ({
  goals: [
    { goal_id: GOAL_ID, number: 1, goal_text: "Greets a classmate by name", status: "ACTIVE", points: [{ week_starting: "2026-10-19", score: 3 }, { week_starting: "2026-10-26", score: 4 }] },
    { goal_id: GOAL_ID_TWO, number: 2, goal_text: "Asks for a break with a card", status: "ACHIEVED", points: [{ week_starting: "2026-10-26", score: 5 }] },
  ],
  summary: { active_goals: 1, achieved_goals: 1, weeks_submitted: 2, weeks_expected: 4, reports_awaiting_review: 0 },
  ...overrides,
});
