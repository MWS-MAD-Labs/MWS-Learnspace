import type { MtssArea, MtssCaseStatus, MtssSafetyOutcome, MtssTeamRole, MtssTier } from "../generated/prisma/client";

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
};

export type MtssStudentRow = {
  id: string;
  nis: string | null;
  full_name: string;
  class: { id: string; name: string } | null;
  open_cases: { id: string; case_number: string; areas: MtssArea[]; status: MtssCaseStatus; tier: MtssTier | null }[];
};
