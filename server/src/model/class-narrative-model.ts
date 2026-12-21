import type { ReviewBlock, ReviewPhaseRole } from "../constants/iep-narrative";
import type { FinalCheck } from "../service/report-final-check-service";
import type { ReportObjective } from "./class-report-model";
import type { ClassNarrativeLearningObjectiveSource, ClassNarrativeLearningObjectiveStatus, ClassNarrativeStatus, ClassReportDeliveryState, ClassReportKind, ReportScale, ReviewKind } from "../generated/prisma/client";
import type { NarrativePart, NarrativeRevisionStatus } from "../constants/class-narrative";

export type NarrativeGroupResponse = { level: number; is_rest: boolean; student_ids: string[]; texts: Partial<Record<NarrativePart, string>> };
export type NarrativeReligionResponse = { code: string; name: string; student_ids: string[]; focus: string; objectives: ReportObjective[]; objective_levels: Record<string, Record<string, number>>; version: number; done: boolean; groups: NarrativeGroupResponse[] };

export type NarrativeSubjectResponse = { subject_id: string; subject_name: string; grades: { id: string; name: string }[]; homeroom_held: boolean; is_religion_subject: boolean; religion_coverage_mode: "ALL" | "SELECTED"; religion_codes: string[]; religions: NarrativeReligionResponse[]; scale: ReportScale | null; level_names: string[] | null; focus: string; objectives: ReportObjective[]; objective_levels: Record<string, Record<string, number>>; version: number; done: boolean; can_reopen: boolean; has_writer: boolean; writers: { person_id: string; name: string }[]; can_write: boolean; groups: NarrativeGroupResponse[]; learning_objective_source?: ClassNarrativeLearningObjectiveSource; learning_objective_status: ClassNarrativeLearningObjectiveStatus; can_mark_learning_objectives_not_applicable: boolean };

// An event of a Mid Semester or Semester narrative: its name and one text for every student, written by the homeroom teacher.
export type NarrativeEventResponse = { id: string; title: string; text: string; version: number; done: boolean; can_write: boolean; can_reopen: boolean };

// The homeroom summary of a monthly narrative: the highlights and the parts of the homeroom teacher, written for groups of students; null for a Mid Semester or Semester narrative.
export type NarrativeSummaryResponse = { version: number; focus_general: string; done: boolean; focus_done: boolean; levels_done: boolean; focus_can_reopen: boolean; levels_can_reopen: boolean; revision_parts: NarrativePart[]; revision_levels: { level: number; parts: NarrativePart[] }[]; can_reopen: boolean; has_writer: boolean; writers: { person_id: string; name: string }[]; can_write: boolean; groups: NarrativeGroupResponse[] };

// A phase of the review of a unit and who reviews in it; approved is set while a narrative is in that phase or past it.
export type ReviewPhaseResponse = { position: number; name: string | null; reviewers: { id: string; name: string; approved: boolean }[] };
export type ReviewPhaseItem = { position: number; name: string | null; role: ReviewPhaseRole | null; reviewers: { id: string; name: string }[] };
// One version of a chain: the phases used from its start (null from the start, else "YYYY-MM") until the next version.
export type ReviewChainVersion = { effective_from: string | null; phases: ReviewPhaseItem[] };
export type ReviewChainResponse = { unit_id: string; class_id?: string; inherited?: boolean; kind: ReviewKind; phases: ReviewPhaseItem[]; versions: ReviewChainVersion[] };
export type ReviewCandidateResponse = { id: string; name: string; can_review: boolean; can_sign_off: boolean };

export type ClassNarrativeResponse = {
  grades: { id: string; name: string; student_ids: string[] }[];
  selected_grade_id: string | null;
  summary: NarrativeSummaryResponse | null;
  // Whether the person sees every subject and the summary, or only what they write.
  sees_all: boolean;
  // Over every subject that has a writer and the summary, whatever the person sees.
  progress: { done: number; total: number; pending: { key: string; name: string; writers: string[] }[] };
  photos_done: boolean;
  photos_can_done: boolean;
  photos_can_reopen: boolean;
  // Every section by name with its writers, whatever the person sees: the points of a revision on another teacher's section are named with it.
  sections: { key: string; name: string; writers: string[] }[];
  // For a reviewer while it waits: the words of the text a student has nothing for, by part of the narrative.
  token_gaps: { student_id: string; student_name: string; section: string; token: string }[];
  // For a reviewer while it waits: the students whose religion has nothing written yet.
  religion_gaps: { student_id: string; student_name: string; section: string; religion: string }[];
  // An approved narrative this person may send back to draft.
  can_return: boolean;
  status: ClassNarrativeStatus | null;
  version: number;
  // The names of the levels of the unit for this kind of report, lowest first: level n is at n - 1.
  scale: string[];
  subjects: NarrativeSubjectResponse[];
  learning_objective_options?: { id: string; name: string; can_add: boolean }[];
  can_add_custom_learning_objective?: boolean;
  can_add_learning_objective?: boolean;
  // The events of a Mid Semester or Semester narrative, in order; empty for a monthly one.
  events: NarrativeEventResponse[];
  // Whether the person may add an event: the homeroom teacher, while the narrative is written and has room for one.
  can_add_event: boolean;
  can_decide: boolean;
  teaches_class: boolean;
  // The phases the narrative goes through with the editor, and the one that holds it now (null when it is not with the editor).
  review: { phases: ReviewPhaseResponse[]; phase: number | null; blocked: ReviewBlock | null };
  // Where the delivery of the reports to the guardians stands once they exist; null before.
  // `photos`: for an approved monthly report, how many active students have a highlight photo, all of them needed before it is sent.
  delivery: { state: ClassReportDeliveryState | null; send_on: string | null; note: string | null; photos: { have: number; total: number } | null; checks: FinalCheck[] | null } | null;
};

// A PHOTO point is about the photos of one student: of a subject (the gallery of an activity), of an event, or else those of the homeroom teacher.
export type NarrativeReviewTarget = { scope: "GENERAL" | "SUMMARY" | "SUMMARY_PART" | "SUBJECT" | "SUBJECT_PART" | "EVENT" | "PHOTO"; subject_id?: string; event_id?: string; student_id?: string; level?: number; part?: NarrativePart; selected_text?: string; source_text?: string };
// `question`: what the writer asked when the point was unclear, kept apart from the editor's words.
export type NarrativeRevisionQuestion = { text: string; by: string; at: string };
// `closed`: who closed an unclear point; `replied_in`: the revision request that answered it.
export type NarrativeRevisionItem = { target: NarrativeReviewTarget; comment: string; status: NarrativeRevisionStatus; question?: NarrativeRevisionQuestion; closed?: { by: string; at: string }; replied_in?: string };
export type NarrativeReviewResponse = { id: string; decision: string; comment: string; phase: number | null; actor_name: string; created_at: string; target?: NarrativeReviewTarget; targets?: NarrativeReviewTarget[]; items?: (NarrativeRevisionItem & { id: string })[] };

// What approving did to the reports of the students: the parts written, and the parts left as they were or too long.
export type NarrativeApplyResponse = { written: number; kept: number; too_long: number };

// A part written for one student on its own, with why, that the editor has not yet looked at.
export type CustomEditResponse = { id: string; student: { id: string; full_name: string }; text: string; subject_name: string | null; field: string; reason: string; edited_by_name: string; created_at: string };

// What became of one narrative approved together with others: approved, or why not.
export type NarrativeApproveResult = { class_id: string; kind: ClassReportKind; key: string; approved: boolean; error: string | null };
