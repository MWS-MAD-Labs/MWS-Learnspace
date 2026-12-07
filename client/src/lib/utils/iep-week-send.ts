import { IepWeekPlanStatusLabel, IepWeekSendText } from "#lib/constants/copy.ts";
import { BadgeTone } from "#lib/constants/ui.ts";
import type { IepWeekSendRow } from "#lib/validation/iep.ts";

// Where a student stands: sent and with the coordinator, sent back, approved, or still to be sent.
export const sendStatus = (row: Pick<IepWeekSendRow, "ready" | "submitted" | "review_status">): { label: string; tone: BadgeTone } => {
  if (row.review_status === "APPROVED") return { label: IepWeekPlanStatusLabel.APPROVED, tone: BadgeTone.SUCCESS };
  if (row.review_status === "IN_REVIEW") return { label: IepWeekPlanStatusLabel.IN_REVIEW, tone: BadgeTone.INFO };
  if (row.review_status === "REVISION_REQUESTED") return { label: IepWeekPlanStatusLabel.REVISION_REQUESTED, tone: BadgeTone.WARNING };
  if (row.submitted) return { label: IepWeekSendText.SUBMITTED, tone: BadgeTone.SUCCESS };
  return row.ready ? { label: IepWeekSendText.READY, tone: BadgeTone.PRIMARY } : { label: IepWeekSendText.NOT_READY, tone: BadgeTone.NEUTRAL };
};

// The week can be sent when at least one student is ready.
export const canSendWeek = (rows: readonly Pick<IepWeekSendRow, "ready">[], sending: boolean) => !sending && rows.some((row) => row.ready);

export const countOf = (done: number, total: number) => `${done}/${total}`;

// The coordinator decides on the students whose week is in review.
export const inReview = (rows: readonly IepWeekSendRow[]) => rows.filter((row) => row.review_status === "IN_REVIEW");
export const hasRevisionNotes = (rows: readonly IepWeekSendRow[]) => rows.some((row) => row.review_status === "REVISION_REQUESTED" && !!row.review_note);
