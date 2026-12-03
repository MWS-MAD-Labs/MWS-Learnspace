import type { ReportObjective } from "./class-report-model";
import type { ClassNarrativeStatus, ClassReportDeliveryState, ReviewStage } from "../generated/prisma/client";
import type { NarrativePart } from "../constants/class-narrative";

export type NarrativeGroupResponse = { level: number; is_rest: boolean; student_ids: string[]; texts: Partial<Record<NarrativePart, string>> };

export type NarrativeSubjectResponse = { subject_id: string; subject_name: string; homeroom_held: boolean; focus: string; objectives: ReportObjective[]; objective_levels: Record<string, Record<string, number>>; version: number; done: boolean; can_reopen: boolean; has_writer: boolean; writers: { person_id: string; name: string }[]; can_write: boolean; groups: NarrativeGroupResponse[] };

// The homeroom summary of a monthly narrative: the highlights and the parts of the homeroom teacher, written for groups of students; null for a Mid Semester or Semester narrative.
export type NarrativeSummaryResponse = { version: number; done: boolean; can_reopen: boolean; has_writer: boolean; writers: { person_id: string; name: string }[]; can_write: boolean; groups: NarrativeGroupResponse[] };

// The stages of the review of a unit, in order.
export type ReviewChainResponse = { unit_id: string; stages: ReviewStage[] };

export type ClassNarrativeResponse = {
  summary: NarrativeSummaryResponse | null;
  status: ClassNarrativeStatus | null;
  version: number;
  subjects: NarrativeSubjectResponse[];
  can_decide: boolean;
  // The stages the narrative goes through with the editor, and the one that holds it now (null when it is not with the editor).
  review: { stages: ReviewStage[]; stage: ReviewStage | null };
  // Where the delivery of the reports to the guardians stands once they exist; null before.
  delivery: { state: ClassReportDeliveryState | null; send_on: string | null; note: string | null } | null;
};

export type NarrativeReviewResponse = { decision: string; comment: string; stage: ReviewStage | null; actor_name: string; created_at: string };

// What approving did to the reports of the students: the parts written, and the parts left as they were or too long.
export type NarrativeApplyResponse = { written: number; kept: number; too_long: number };

// A part written for one student on its own, with why, that the editor has not yet looked at.
export type CustomEditResponse = { id: string; student: { id: string; full_name: string }; text: string; subject_name: string | null; field: string; reason: string; edited_by_name: string; created_at: string };
