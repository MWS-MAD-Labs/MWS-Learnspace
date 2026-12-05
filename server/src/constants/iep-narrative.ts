import { IepNarrativePart, IepReportType, ReviewKind } from "../generated/prisma/client";

// The documents whose review a unit sets phases for, and the cards of an IEP narrative: both live in the schema.
export { IepNarrativePart, ReviewKind } from "../generated/prisma/client";

export const IEP_REVIEW_KIND: Record<IepReportType, ReviewKind> = {
  [IepReportType.WEEKLY]: ReviewKind.IEP_WEEKLY,
  [IepReportType.MONTHLY]: ReviewKind.IEP_MONTHLY,
  [IepReportType.MID_SEMESTER]: ReviewKind.IEP_MID_SEMESTER,
  [IepReportType.SEMESTER]: ReviewKind.IEP_SEMESTER,
};

// The cards of each kind of report, in the order they are shown.
export const IEP_NARRATIVE_PARTS: Record<IepReportType, readonly IepNarrativePart[]> = {
  [IepReportType.WEEKLY]: [IepNarrativePart.STRENGTHS, IepNarrativePart.CHALLENGES, IepNarrativePart.SPECIAL_NOTE, IepNarrativePart.HOME_SCHOOL_POINTS],
  [IepReportType.MONTHLY]: [IepNarrativePart.NARRATIVE, IepNarrativePart.GOAL_NOTES, IepNarrativePart.RECOMMENDATIONS],
  [IepReportType.MID_SEMESTER]: [IepNarrativePart.NARRATIVE, IepNarrativePart.GOAL_NOTES, IepNarrativePart.RECOMMENDATIONS],
  [IepReportType.SEMESTER]: [IepNarrativePart.NARRATIVE, IepNarrativePart.GOAL_NOTES, IepNarrativePart.RECOMMENDATIONS],
};

export enum IepNarrativeErrorMessage {
  INVALID_KIND = "Kind must be CLASS_REPORT, IEP_WEEKLY, IEP_MONTHLY, IEP_MID_SEMESTER or IEP_SEMESTER",
  INVALID_PART = "Unknown part of the narrative",
  PART_NOT_FOR_REPORT = "This part is not written for this kind of report",
  INVALID_VALUE = "The value does not fit this part",
  BY_NARRATIVE = "This report is reviewed through its narrative",
  NOT_SENDABLE = "Only a generated report, or one that needs a revision, can be sent for review",
  NO_REVIEWERS = "This unit has no reviewers for this report yet",
  NOT_READY = "Some parts of the narrative are not done yet",
  NOT_WAITING = "The narrative is not waiting for a review",
  ALREADY_APPROVED = "You already approved this phase",
  NOT_YOUR_PHASE = "This narrative waits for the reviewers of another phase",
  COMMENT_REQUIRED = "A reason is required to send the narrative back",
}
