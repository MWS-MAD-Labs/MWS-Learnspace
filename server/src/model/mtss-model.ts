import type { Gender, MtssArea, MtssCaseStatus, MtssDecisionStatus, MtssDecisionType, MtssSafetyOutcome, MtssTeamRole, MtssTier, TeacherRole } from "../generated/prisma/client";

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
  areas: MtssArea[];
  best_for: string[];
  steps: string[];
  materials: string[];
  duration_minutes: number | null;
  group_friendly: boolean;
  tags: string[];
  is_active: boolean;
  version: number;
  created_by: MtssPersonRef;
  created_at: string;
  updated_at: string;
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

export type MtssStudentRow = {
  id: string;
  nis: string | null;
  full_name: string;
  class: { id: string; name: string } | null;
  grade: { id: string; name: string } | null;
  gender: Gender;
  // The status Central gives the student.
  is_active: boolean;
  // The special education teachers who support the student.
  // is_you marks the person who asked, so a screen can say "You" for them.
  se_teachers: (MtssPersonRef & { is_you: boolean })[];
  // When the oldest open case of the student was opened, null without one. The screen turns it into a duration.
  open_since: string | null;
  open_cases: { id: string; case_number: string; areas: MtssArea[]; status: MtssCaseStatus; tier: MtssTier | null }[];
};

export type MtssClassRow = {
  id: string;
  name: string;
  grade: { id: string; name: string };
  student_count: number;
  homeroom: MtssPersonRef[];
};

export type MtssClassDetail = {
  id: string;
  name: string;
  grade: { id: string; name: string };
  teachers: { person_id: string; name: string; role: TeacherRole; subject: string | null }[];
};
