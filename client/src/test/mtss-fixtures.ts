import { MtssArea, MtssCaseStatus, MtssDecisionStatus, MtssDecisionType, MtssSafetyOutcome, MtssTeamRole, MtssTier } from "#lib/constants/mtss.ts";
import type { MtssCase, MtssDecision, MtssStrategy } from "#lib/validation/mtss.ts";

export const STRATEGY_ID = "5a000000-0000-4000-8000-000000000001";
export const CASE_ID = "7c000000-0000-4000-8000-000000000001";
export const STUDENT_ID = "5d000000-0000-4000-8000-000000000001";
export const LEAD = { person_id: "p-lead", name: "Lead Teacher" };

export const strategy = (over: Partial<MtssStrategy> = {}): MtssStrategy => ({
  id: STRATEGY_ID,
  name: "Check In Check Out",
  overview: "A daily check in with an adult.",
  how_it_works: "The student meets the mentor before and after school.",
  tiers: [MtssTier.TIER_2],
  areas: [MtssArea.BEHAVIOR, MtssArea.SEL],
  best_for: ["Students who need a predictable start"],
  steps: ["Greet", "Set a goal"],
  materials: [],
  duration_minutes: 10,
  group_friendly: false,
  tags: ["mentor"],
  is_active: true,
  version: 1,
  created_by: { person_id: "p-manager", name: "Manager" },
  created_at: "2026-11-01T00:00:00.000Z",
  updated_at: "2026-11-01T00:00:00.000Z",
  ...over,
});

export const mtssCase = (over: Partial<MtssCase> = {}): MtssCase => ({
  id: CASE_ID,
  case_number: "MTSS-2026-0001",
  student: { id: STUDENT_ID, nis: "2401", full_name: "Ana Putri", class: { id: "c1000000-0000-4000-8000-000000000001", name: "Class 3A" } },
  areas: [MtssArea.LITERACY],
  status: MtssCaseStatus.INTAKE,
  tier: null,
  concern: "Reads well below the class",
  strengths: "Curious and kind",
  student_voice: null,
  family_input: null,
  lead: LEAD,
  team: [{ ...LEAD, role: MtssTeamRole.LEAD }],
  safety: { outcome: MtssSafetyOutcome.CLEAR_FOR_MTSS, pathway_reference: null, completed_by: LEAD, completed_at: "2026-11-02T03:00:00.000Z" },
  next_review_at: null,
  opened_at: "2026-11-02T03:00:00.000Z",
  version: 1,
  can_edit: true,
  can_manage: false,
  can_team: true,
  can_propose: true,
  pending_decision: null,
  ...over,
});

export const DECISION_ID = "8d000000-0000-4000-8000-000000000001";

export const decision = (over: Partial<MtssDecision> = {}): MtssDecision => ({
  id: DECISION_ID,
  case: { id: CASE_ID, case_number: "MTSS-2026-0001", student: { id: STUDENT_ID, full_name: "Ana Putri" } },
  type: MtssDecisionType.START_TARGETED,
  status: MtssDecisionStatus.PROPOSED,
  from_tier: null,
  to_tier: MtssTier.TIER_2,
  to_status: MtssCaseStatus.PLANNING,
  rationale: "Data shows a gap",
  closure_reason: null,
  next_review_at: "2026-12-14",
  proposed_by: LEAD,
  proposed_at: "2026-11-17T03:00:00.000Z",
  decided_by: null,
  decided_at: null,
  decision_note: null,
  version: 1,
  can_decide: false,
  can_withdraw: true,
  ...over,
});

export const paging = (total: number) => ({ page: 1, size: 10, total, total_pages: 1 });
