import type { ReportObjective } from "./class-report-model";
import type { ClassNarrativeStatus } from "../generated/prisma/client";
import type { NarrativePart } from "../constants/class-narrative";

export type NarrativeGroupResponse = { level: number; is_rest: boolean; student_ids: string[]; texts: Partial<Record<NarrativePart, string>> };

export type NarrativeSubjectResponse = { subject_id: string; subject_name: string; homeroom_held: boolean; focus: string; objectives: ReportObjective[]; version: number; done: boolean; has_writer: boolean; can_write: boolean; groups: NarrativeGroupResponse[] };

export type ClassNarrativeResponse = {
  status: ClassNarrativeStatus | null;
  version: number;
  subjects: NarrativeSubjectResponse[];
  can_decide: boolean;
};

export type NarrativeReviewResponse = { decision: string; comment: string; actor_name: string; created_at: string };

// What approving did to the reports of the students: the parts written, and the parts left as they were or too long.
export type NarrativeApplyResponse = { written: number; kept: number; too_long: number };

// A part written for one student on its own, with why, that the editor has not yet looked at.
export type CustomEditResponse = { id: string; student: { id: string; full_name: string }; subject_name: string | null; field: string; reason: string; edited_by_name: string; created_at: string };
