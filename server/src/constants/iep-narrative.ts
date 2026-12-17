import { ClassReportKind, IepNarrativePart, IepReportType, ReviewKind } from "../generated/prisma/client";
import { Permission } from "../permissions";

// The documents whose review a unit sets phases for, and the cards of an IEP narrative: both live in the schema.
export { IepNarrativePart, ReviewKind } from "../generated/prisma/client";

// A weekly report is approved with the plan of its week, so it has no narrative and no review of its own.
export type NarrativeReportType = Exclude<IepReportType, typeof IepReportType.WEEKLY>;
export const isNarrativeReport = (type: IepReportType): type is NarrativeReportType => type !== IepReportType.WEEKLY;

// The documents a unit sets the review phases of: the weekly report is not one of them.
export const REVIEW_KINDS = [ReviewKind.CLASS_REPORT, ReviewKind.CLASS_MID_SEMESTER, ReviewKind.CLASS_SEMESTER, ReviewKind.IEP_MONTHLY, ReviewKind.IEP_MID_SEMESTER, ReviewKind.IEP_SEMESTER] as const;

// The chain each kind of class report is reviewed by, and back.
export const CLASS_REVIEW_KIND: Record<ClassReportKind, ReviewKind> = {
  [ClassReportKind.MONTHLY]: ReviewKind.CLASS_REPORT,
  [ClassReportKind.MID_SEMESTER]: ReviewKind.CLASS_MID_SEMESTER,
  [ClassReportKind.SEMESTER]: ReviewKind.CLASS_SEMESTER,
};
export const classReviewKind = (kind: ClassReportKind) => CLASS_REVIEW_KIND[kind];
export const reportKindOfReview = (kind: ReviewKind) => (Object.keys(CLASS_REVIEW_KIND) as ClassReportKind[]).find((report) => CLASS_REVIEW_KIND[report] === kind) ?? null;
export const isClassReviewKind = (kind: ReviewKind) => reportKindOfReview(kind) !== null;

// What a phase of a class report chain asks of its reviewers: to review, with report.manage or report.review, or to sign off, with report.approve.
export enum ReviewPhaseRole {
  REVIEW = "REVIEW",
  SIGN_OFF = "SIGN_OFF",
}
// Why nobody can decide on a narrative with the editor: the unit has no phases for the report, or every reviewer of the phase teaches the class.
export enum ReviewBlock {
  NO_PHASES = "NO_PHASES",
  NO_REVIEWER_LEFT = "NO_REVIEWER_LEFT",
}
export const ROLE_PERMISSIONS: Record<ReviewPhaseRole, readonly Permission[]> = {
  [ReviewPhaseRole.REVIEW]: [Permission.REPORT_MANAGE, Permission.REPORT_REVIEW],
  [ReviewPhaseRole.SIGN_OFF]: [Permission.REPORT_APPROVE],
};
export const holdsRole = (role: ReviewPhaseRole, permissions: readonly string[]) => ROLE_PERMISSIONS[role].some((permission) => permissions.includes(permission));

// The last phase of a Mid Semester or Semester chain with more than one phase is the sign-off; every other phase of a class chain reviews.
export function reviewPhaseRole(kind: ReviewKind, position: number, count: number): ReviewPhaseRole | null {
  if (!isClassReviewKind(kind)) return null;
  return kind !== ReviewKind.CLASS_REPORT && count > 1 && position === count - 1 ? ReviewPhaseRole.SIGN_OFF : ReviewPhaseRole.REVIEW;
}

export enum ReviewPhaseName {
  EDITOR = "Editor Review",
  REVIEW = "Review",
  SIGN_OFF = "Principal Sign-off",
}

// What a phase of a class report chain is called, by its place: the last phase of a Mid Semester or Semester chain is the sign-off of the principal,
// a lone phase is the editor, the others are counted. The phases of the IEP stay unnamed.
export function reviewPhaseName(kind: ReviewKind, position: number, count: number): string | null {
  if (!isClassReviewKind(kind)) return null;
  const signs = kind !== ReviewKind.CLASS_REPORT && count > 1;
  if (signs && position === count - 1) return ReviewPhaseName.SIGN_OFF;
  const reviews = signs ? count - 1 : count;
  return reviews === 1 ? ReviewPhaseName.EDITOR : `${ReviewPhaseName.REVIEW} ${position + 1}`;
}

export const IEP_REVIEW_KIND: Record<NarrativeReportType, ReviewKind> = {
  [IepReportType.MONTHLY]: ReviewKind.IEP_MONTHLY,
  [IepReportType.MID_SEMESTER]: ReviewKind.IEP_MID_SEMESTER,
  [IepReportType.SEMESTER]: ReviewKind.IEP_SEMESTER,
};

// The cards of each kind of report, in the order they are shown.
export const IEP_NARRATIVE_PARTS: Record<NarrativeReportType, readonly IepNarrativePart[]> = {
  [IepReportType.MONTHLY]: [IepNarrativePart.NARRATIVE, IepNarrativePart.GOAL_NOTES, IepNarrativePart.RECOMMENDATIONS],
  [IepReportType.MID_SEMESTER]: [IepNarrativePart.NARRATIVE, IepNarrativePart.GOAL_NOTES, IepNarrativePart.RECOMMENDATIONS],
  [IepReportType.SEMESTER]: [IepNarrativePart.NARRATIVE, IepNarrativePart.GOAL_NOTES, IepNarrativePart.RECOMMENDATIONS],
};

export enum IepNarrativeErrorMessage {
  INVALID_KIND = "Kind must be CLASS_REPORT, IEP_MONTHLY, IEP_MID_SEMESTER or IEP_SEMESTER",
  INVALID_PART = "Unknown part of the narrative",
  PART_NOT_FOR_REPORT = "This part is not written for this kind of report",
  INVALID_VALUE = "The value does not fit this part",
  WEEKLY_NOT_REVIEWED = "A weekly report is approved with the plan of its week, it has no narrative to review",
  BY_NARRATIVE = "This report is reviewed through its narrative",
  NOT_SENDABLE = "Only a generated report, or one that needs a revision, can be sent for review",
  NO_REVIEWERS = "This unit has no reviewers for this report yet",
  NOT_READY = "Some parts of the narrative are not done yet",
  NOT_WAITING = "The narrative is not waiting for a review",
  ALREADY_APPROVED = "You already approved this phase",
  NOT_YOUR_PHASE = "This narrative waits for the reviewers of another phase",
  COMMENT_REQUIRED = "A reason is required to send the narrative back",
}
