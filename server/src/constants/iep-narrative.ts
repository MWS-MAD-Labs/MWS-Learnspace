import { ClassReportKind, IepNarrativePart, IepReportType, ReviewKind } from "../generated/prisma/client";
import { Permission } from "../permissions";

// The documents whose review a unit sets phases for, and the cards of an IEP narrative: both live in the schema.
export { IepNarrativePart, ReviewKind } from "../generated/prisma/client";

// A weekly report is approved with the plan of its week, so it has no narrative and no review of its own.
export type NarrativeReportType = Exclude<IepReportType, typeof IepReportType.WEEKLY>;
export const isNarrativeReport = (type: IepReportType): type is NarrativeReportType => type !== IepReportType.WEEKLY;

// The documents a unit sets the reviewers of. The weeks of the IEP have one phase and no sign-off.
export const REVIEW_KINDS = [ReviewKind.CLASS_REPORT, ReviewKind.CLASS_MID_SEMESTER, ReviewKind.CLASS_SEMESTER, ReviewKind.IEP_PROGRAM, ReviewKind.IEP_WEEKLY, ReviewKind.IEP_MONTHLY, ReviewKind.IEP_MID_SEMESTER, ReviewKind.IEP_SEMESTER] as const;

// The chain each kind of class report is reviewed by, and back.
export const CLASS_REVIEW_KIND: Record<ClassReportKind, ReviewKind> = {
  [ClassReportKind.MONTHLY]: ReviewKind.CLASS_REPORT,
  [ClassReportKind.MID_SEMESTER]: ReviewKind.CLASS_MID_SEMESTER,
  [ClassReportKind.SEMESTER]: ReviewKind.CLASS_SEMESTER,
};
export const classReviewKind = (kind: ClassReportKind) => CLASS_REVIEW_KIND[kind];
export const reportKindOfReview = (kind: ReviewKind) => (Object.keys(CLASS_REVIEW_KIND) as ClassReportKind[]).find((report) => CLASS_REVIEW_KIND[report] === kind) ?? null;
// Whether the chain ends with the Principal Sign-off: every document but the weeks of the IEP.
export const endsWithSignOff = (kind: ReviewKind) => kind !== ReviewKind.IEP_WEEKLY;
// The coordinators of the unit decide on these until phases are set, so having none is not a gap.
export const keepsCoordinators = (kind: ReviewKind) => kind === ReviewKind.IEP_WEEKLY || kind === ReviewKind.IEP_PROGRAM;
export const isClassReviewKind = (kind: ReviewKind) => reportKindOfReview(kind) !== null;

// What a phase asks of its reviewers: to review or to sign off. The permissions are those of the document: report.manage or report.review and
// report.approve for a class report, iep.manage and iep.approve for an IEP report.
export enum ReviewPhaseRole {
  REVIEW = "REVIEW",
  SIGN_OFF = "SIGN_OFF",
}
// Why nobody can decide on a narrative with the editor: the unit has no phases for the report, nobody who may sign off is set, or every reviewer of
// the phase teaches the class or supports the student.
export enum ReviewBlock {
  NO_PHASES = "NO_PHASES",
  NO_SIGN_OFF = "NO_SIGN_OFF",
  NO_REVIEWER_LEFT = "NO_REVIEWER_LEFT",
}
const CLASS_ROLE_PERMISSIONS: Record<ReviewPhaseRole, readonly Permission[]> = {
  [ReviewPhaseRole.REVIEW]: [Permission.REPORT_MANAGE, Permission.REPORT_REVIEW],
  [ReviewPhaseRole.SIGN_OFF]: [Permission.REPORT_APPROVE],
};
const IEP_ROLE_PERMISSIONS: Record<ReviewPhaseRole, readonly Permission[]> = {
  [ReviewPhaseRole.REVIEW]: [Permission.IEP_MANAGE],
  [ReviewPhaseRole.SIGN_OFF]: [Permission.IEP_APPROVE],
};
export const rolePermissions = (kind: ReviewKind, role: ReviewPhaseRole) => (isClassReviewKind(kind) ? CLASS_ROLE_PERMISSIONS : IEP_ROLE_PERMISSIONS)[role];
export const holdsRole = (kind: ReviewKind, role: ReviewPhaseRole, permissions: readonly string[]) => rolePermissions(kind, role).some((permission) => permissions.includes(permission));

// What a waiting report asks of a person: a review, the sign-off, or their part of a revision.
export enum WaitingAct {
  REVIEW = "REVIEW",
  SIGN_OFF = "SIGN_OFF",
  REVISE = "REVISE",
}

// Who a report waits for, as the tracker names them; Report Setup when nobody can decide on it.
export enum WaitingRole {
  HOMEROOM = "HOMEROOM",
  SUBJECT_TEACHER = "SUBJECT_TEACHER",
  EDITOR = "EDITOR",
  PRINCIPAL = "PRINCIPAL",
  SE_TEACHER = "SE_TEACHER",
  // Whoever reviews a document that has no editor phase: the weeks, and a Plan IEP the coordinators still decide on.
  REVIEWER = "REVIEWER",
  REPORT_SETUP = "REPORT_SETUP",
}

// The last phase is the sign-off, every other phase reviews. A lone phase only reviews: its sign-off is still to be set.
export function reviewPhaseRole(position: number, count: number): ReviewPhaseRole {
  return count > 1 && position === count - 1 ? ReviewPhaseRole.SIGN_OFF : ReviewPhaseRole.REVIEW;
}

export enum ReviewPhaseName {
  EDITOR = "Editor Review",
  REVIEW = "Review",
  SIGN_OFF = "Principal Sign-off",
  REVIEWER = "Reviewer",
}

// What a phase is called, by its place: the last phase is the sign-off of the principal, a lone review is the editor, the others are counted.
export function reviewPhaseName(position: number, count: number): string {
  const signs = count > 1;
  if (signs && position === count - 1) return ReviewPhaseName.SIGN_OFF;
  const reviews = signs ? count - 1 : count;
  return reviews === 1 ? ReviewPhaseName.EDITOR : `${ReviewPhaseName.REVIEW} ${position + 1}`;
}

export const IEP_REVIEW_KIND: Record<NarrativeReportType, ReviewKind> = {
  [IepReportType.MONTHLY]: ReviewKind.IEP_MONTHLY,
  [IepReportType.MID_SEMESTER]: ReviewKind.IEP_MID_SEMESTER,
  [IepReportType.SEMESTER]: ReviewKind.IEP_SEMESTER,
};

export const iepTypeOfReview = (kind: ReviewKind) => (Object.keys(IEP_REVIEW_KIND) as NarrativeReportType[]).find((type) => IEP_REVIEW_KIND[type] === kind) ?? null;

// The documents of the IEP the tracker follows, in the order they are offered.
export const IEP_TRACKER_KINDS = [ReviewKind.IEP_WEEKLY, ReviewKind.IEP_MONTHLY, ReviewKind.IEP_MID_SEMESTER, ReviewKind.IEP_SEMESTER, ReviewKind.IEP_PROGRAM] as const;
export type IepTrackerKind = (typeof IEP_TRACKER_KINDS)[number];

// The cards of each kind of report, in the order they are shown.
export const IEP_NARRATIVE_PARTS: Record<NarrativeReportType, readonly IepNarrativePart[]> = {
  [IepReportType.MONTHLY]: [IepNarrativePart.NARRATIVE, IepNarrativePart.GOAL_NOTES, IepNarrativePart.RECOMMENDATIONS],
  [IepReportType.MID_SEMESTER]: [IepNarrativePart.NARRATIVE, IepNarrativePart.GOAL_NOTES, IepNarrativePart.RECOMMENDATIONS],
  [IepReportType.SEMESTER]: [IepNarrativePart.NARRATIVE, IepNarrativePart.GOAL_NOTES, IepNarrativePart.RECOMMENDATIONS],
};

export enum IepNarrativeErrorMessage {
  INVALID_KIND = "Kind must be CLASS_REPORT, CLASS_MID_SEMESTER, CLASS_SEMESTER, IEP_PROGRAM, IEP_WEEKLY, IEP_MONTHLY, IEP_MID_SEMESTER or IEP_SEMESTER",
  INVALID_TRACKER_KIND = "Kind must be IEP_WEEKLY, IEP_MONTHLY, IEP_MID_SEMESTER, IEP_SEMESTER or IEP_PROGRAM",
  INVALID_PART = "Unknown part of the narrative",
  PART_NOT_FOR_REPORT = "This part is not written for this kind of report",
  INVALID_VALUE = "The value does not fit this part",
  WEEKLY_NOT_REVIEWED = "A weekly report is approved with the plan of its week, it has no narrative to review",
  BY_NARRATIVE = "This report is reviewed through its narrative",
  NOT_SENDABLE = "Only a generated report, or one that needs a revision, can be sent for review",
  NO_REVIEWERS = "No review phases are set for this report type in this unit yet. Ask whoever manages reports to set them in Report Setup",
  NO_SIGN_OFF = "Nobody is set to sign off this report type yet. Ask whoever manages reports to set the Principal Sign-off in Report Setup",
  NO_REVIEWER_LEFT = "Every reviewer of this phase supports this student, so nobody can approve it. Ask whoever manages reports to add another reviewer in Report Setup",
  WRITER_CANNOT_REVIEW = "You support this student, so another reviewer decides on this report",
  NOT_READY = "Some parts of the narrative are not done yet",
  NOT_WAITING = "The narrative is not waiting for a review",
  ALREADY_APPROVED = "You already approved this phase",
  NOT_YOUR_PHASE = "This narrative waits for the reviewers of another phase",
  COMMENT_REQUIRED = "A reason is required to send the narrative back",
}
