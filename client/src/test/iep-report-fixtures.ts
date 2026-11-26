import { IepCoverageStatus, IepReportStatus, IepReportType, IepReviewDecision } from "#lib/constants/iep.ts";
import type { IepCoverage, IepReport, IepReportItem, IepReportList, IepReportSnapshot } from "#lib/validation/iep-report.ts";
import { GOAL_ID, IEP_STUDENT_ID, PLAN_ID } from "./iep-fixtures.ts";

// A person who acted on a report: the teacher by default, the coordinator when the permission to manage is given.
export const person = (email = "sari@millennia21.id", permissions: string[] = ["learnspace.iep.write"], role = "SE Teacher") => ({ name: email.split("@")[0]!, email, role, permissions });

export const REPORT_ID = "c4d10000-0000-4000-8000-000000000001";
export const SECOND_REPORT_ID = "c4d10000-0000-4000-8000-000000000002";
export const REPORT_VERSION_ID = "d5e20000-0000-4000-8000-000000000001";
export const WEEK = "2026-09-14";

export const reportSnapshot = (over: Partial<IepReportSnapshot> = {}): IepReportSnapshot => ({
  student: { id: IEP_STUDENT_ID, full_name: "Alya Putri" },
  report_type: IepReportType.WEEKLY,
  period_start: WEEK,
  period_end: "2026-09-20",
  generated_at: "2026-09-21T02:00:00.000Z",
  goals: [
    {
      goal_id: GOAL_ID,
      goal_version_id: "7b3f0000-0000-4000-8000-000000000001",
      goal_text: "Greets a classmate by name",
      strategy_support: "Picture cards at the door",
      success_criteria: "Three greetings a day",
      status: "ACTIVE",
      latest_score: 4,
      evidence_count: 1,
    },
  ],
  entries: [
    {
      entry_id: "e7a10000-0000-4000-8000-000000000001",
      week_starting: WEEK,
      goal_id: GOAL_ID,
      score: 4,
      achievement_confirmed: false,
      strategy_support: "Picture cards",
      response_outcome: "Greeted two classmates with a prompt",
    },
  ],
  week_notes: [{ week_starting: WEEK, strengths: "Warm and eager", challenges: "A reminder at the door", special_note: "Math was heavy this week", home_school_points: ["Practise names at dinner"] }],
  ...over,
});

export const report = (over: Partial<IepReport> = {}): IepReport => ({
  id: REPORT_ID,
  student: { id: IEP_STUDENT_ID, nis: "2400001", full_name: "Alya Putri" },
  class_label: "Grade 1 Class a",
  se_teachers: ["Bu Sari"],
  student_words: { nick_name: "Alya", homeroom_teachers: [], supporting_homeroom_teachers: [], subject_teachers: [], principal: null, se_head: null, guardians: [] },
  plan_id: PLAN_ID,
  report_type: IepReportType.WEEKLY,
  period_start: WEEK,
  period_end: "2026-09-20",
  status: IepReportStatus.GENERATED,
  version: 1,
  is_stale: false,
  current: { id: REPORT_VERSION_ID, version_number: 1, generated_at: "2026-09-21T02:00:00.000Z", generated_by: person(), snapshot: reportSnapshot() },
  reviews: [],
  period_ended: true,
  can_submit: true,
  can_review: false,
  can_publish: false,
  can_resend: false,
  can_edit_narrative: false,
  delivery: null,
  publication: null,
  ...over,
});

export const reportItem = (over: Partial<IepReportItem> = {}): IepReportItem => ({
  id: REPORT_ID,
  student: { id: IEP_STUDENT_ID, full_name: "Alya Putri" },
  plan_id: PLAN_ID,
  report_type: IepReportType.WEEKLY,
  period_start: WEEK,
  period_end: "2026-09-20",
  status: IepReportStatus.GENERATED,
  version: 1,
  is_stale: false,
  period_ended: true,
  in_progress: false,
  version_number: 1,
  generated_at: "2026-09-21T02:00:00.000Z",
  updated_at: "2026-09-21T02:00:00.000Z",
  published_at: null,
  ...over,
});

export const reportList = (items: IepReportItem[] = [reportItem()], over: Partial<IepReportList["paging"]> = {}): IepReportList => ({
  items,
  paging: { page: 1, size: 10, total: items.length, total_pages: items.length === 0 ? 0 : 1, ...over },
});

export const reviewed = (decision: IepReviewDecision, over = {}) => ({
  id: "f6a30000-0000-4000-8000-000000000001",
  report_version: 1,
  decision,
  comment: null,
  actor: person("ratih@millennia21.id", ["learnspace.iep.manage"], "SE Coordinator"),
  created_at: "2026-09-22T03:00:00.000Z",
  items: [],
  ...over,
});

export const coverageWeek = (week_starting: string, status: IepCoverageStatus, note: string | null = null): IepCoverage["weeks"][number] => ({ week_starting, status, note });

export const coverage = (plan_id: string, period_start: string, over: Partial<IepCoverage> = {}): IepCoverage => ({
  plan_id,
  period_start,
  period_end: period_start,
  period_ended: true,
  complete: false,
  weeks: [],
  ...over,
});
