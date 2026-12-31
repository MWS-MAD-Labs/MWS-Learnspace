import type { IepNarrativePart, IepNarrativeStatus, IepReportStatus, IepReportType, ReviewKind } from "../generated/prisma/client";
import type { ReviewBlock } from "../constants/iep-narrative";
import type { ReviewPhaseResponse } from "./class-narrative-model";

// One card: its words (text, points or notes by the part), its version, whether it is done, and whether the person may change it now.
export type IepNarrativeSectionResponse = { part: IepNarrativePart; value: unknown; version: number; done: boolean; can_write: boolean };

export type IepReportNarrativeResponse = {
  report_id: string;
  report_type: IepReportType;
  report_status: IepReportStatus;
  kind: ReviewKind;
  status: IepNarrativeStatus;
  // 0 before anything was written.
  version: number;
  sections: IepNarrativeSectionResponse[];
  can_decide: boolean;
  // `blocked`: why nobody can decide on it now, while it is with the reviewers.
  review: { phases: ReviewPhaseResponse[]; phase: number | null; blocked: ReviewBlock | null };
};

export type IepNarrativeReviewResponse = { decision: string; comment: string; phase: number | null; actor_name: string; created_at: string };
