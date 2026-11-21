import type { Gender, MtssAction, MtssArea, MtssCaseStatus, MtssCriterion, MtssDirection, MtssFrequency, MtssInterventionStatus, MtssNextStep, MtssOutcome, MtssPauseReason, MtssProgressMode, MtssSignal, MtssSkipReason, MtssWeeklyFocus, TeacherRole, MtssDecisionStatus, MtssDecisionType, MtssSafetyOutcome, MtssTeamRole, MtssTier } from "../generated/prisma/client";

export type MtssPaging = { page: number; size: number; total: number; total_pages: number };

export const pagingOf = (page: number, size: number, total: number): MtssPaging => ({
  page,
  size,
  total,
  total_pages: Math.max(1, Math.ceil(total / size)),
});

export type MtssPersonRef = { person_id: string; name: string };

export type MtssPersonRow = MtssPersonRef & { email: string };

export type MtssStrategyResponse = {
  id: string;
  name: string;
  overview: string;
  how_it_works: string;
  tiers: MtssTier[];
  focus_areas: { id: string; name: string }[];
  best_for: string[];
  steps: string[];
  materials: string[];
  duration_minutes: number | null;
  group_friendly: boolean;
  tags: string[];
  is_active: boolean;
  version: number;
  created_by: MtssPersonRef | null;
  created_at: string;
  updated_at: string;
};

export type MtssFocusAreaRuleResponse = { subject: { key: string; name: string } | null; job_position: string | null; role: TeacherRole | null };

export type MtssFocusAreaResponse = {
  id: string;
  name: string;
  is_universal: boolean;
  is_active: boolean;
  rules: MtssFocusAreaRuleResponse[];
  version: number;
  created_by: MtssPersonRef | null;
};

export type MtssGoalTemplateResponse = {
  id: string;
  focus_area: { id: string; name: string };
  tiers: MtssTier[];
  title: string;
  mode: MtssProgressMode;
  unit: string | null;
  direction: MtssDirection | null;
  criteria: MtssCriterion[];
  is_active: boolean;
  version: number;
  created_by: MtssPersonRef | null;
};

export type MtssRuleOptions = { subjects: { key: string; name: string }[]; job_positions: string[]; roles: TeacherRole[] };

export type MtssCheckInResponse = {
  id: string;
  date: string;
  performed: boolean;
  skip_reason: MtssSkipReason | null;
  value: number | null;
  signal: MtssSignal | null;
  note: string | null;
  weekly_focus: MtssWeeklyFocus | null;
  author: MtssPersonRef;
  version: number;
  can_edit: boolean;
};

export type MtssInterventionResponse = {
  id: string;
  student: { id: string; nis: string | null; full_name: string; gender: Gender; grade: { id: string; name: string } | null; se_teachers: MtssPersonRef[] };
  class: { id: string; name: string } | null;
  focus_area: { id: string; name: string };
  tier: MtssTier;
  status: MtssInterventionStatus;
  owner: MtssPersonRef;
  goal: { template_id: string; title: string; mode: MtssProgressMode; unit: string | null; direction: MtssDirection | null };
  baseline: { value: number | null; signal: MtssSignal | null };
  target_value: number | null;
  criterion: MtssCriterion;
  frequency: MtssFrequency;
  duration_weeks: number;
  started_on: string;
  review_on: string;
  // The day it was last resumed after a pause, if it ever was.
  resumed_on: string | null;
  strategies: { id: string; name: string; overview: string; duration_minutes: number | null; group_friendly: boolean }[];
  safety: { outcome: MtssSafetyOutcome; pathway_reference: string | null; completed_at: string } | null;
  pause_reason: MtssPauseReason | null;
  outcome: MtssOutcome | null;
  next_step: MtssNextStep | null;
  completed_at: string | null;
  progress: { baseline: number | MtssSignal | null; latest: number | MtssSignal | null; target: number | null; unit: string | null; direction: MtssDirection | null };
  check_ins_done: number;
  criterion_met: boolean;
  next_check_in_due: string | null;
  can_check_in: boolean;
  can_edit: boolean;
  can_end: boolean;
  version: number;
  // What happened to it, newest first. Read for one intervention only, not for a list.
  history?: MtssInterventionChange[];
};

// One change of an intervention: what was done, when, by whom, and the reason or result that came with it (for a new owner, who).
export type MtssInterventionChange = { action: MtssAction; at: string; by: MtssPersonRef; reason: string | null };

export type MtssInterventionOptions = {
  areas: MtssFocusAreaResponse[];
  students: { student_id: string; active_area_ids: string[] }[];
};

export type MtssCaseResponse = {
  id: string;
  case_number: string;
  student: { id: string; nis: string | null; full_name: string; class: { id: string; name: string } | null };
  areas: MtssArea[];
  status: MtssCaseStatus;
  tier: MtssTier | null;
  concern: string;
  strengths: string;
  student_voice: string | null;
  family_input: string | null;
  lead: MtssPersonRef;
  team: (MtssPersonRef & { role: MtssTeamRole })[];
  safety: { outcome: MtssSafetyOutcome; pathway_reference: string | null; completed_by: MtssPersonRef; completed_at: string } | null;
  next_review_at: string | null;
  opened_at: string;
  version: number;
  can_edit: boolean;
  can_manage: boolean;
  // The team is set by a manager or by the lead.
  can_team: boolean;
  // The team may propose a decision: the case is open, none waits, and the person is a manager or on the team who writes.
  can_propose: boolean;
  // The decision waiting for a manager, if there is one.
  pending_decision: { id: string; type: MtssDecisionType; proposed_by: MtssPersonRef; proposed_at: string } | null;
};

export type MtssDecisionResponse = {
  id: string;
  case: { id: string; case_number: string; student: { id: string; full_name: string } };
  type: MtssDecisionType;
  status: MtssDecisionStatus;
  from_tier: MtssTier | null;
  to_tier: MtssTier | null;
  to_status: MtssCaseStatus;
  rationale: string;
  closure_reason: string | null;
  next_review_at: string | null;
  proposed_by: MtssPersonRef;
  proposed_at: string;
  decided_by: MtssPersonRef | null;
  decided_at: string | null;
  decision_note: string | null;
  version: number;
  // A manager other than the proposer may approve or reject a decision that waits; only its proposer may withdraw it.
  can_decide: boolean;
  can_withdraw: boolean;
};
