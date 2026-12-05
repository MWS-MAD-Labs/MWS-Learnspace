import { IEP_POINTS_PARTS, IepNarrativePart, IepNarrativeText } from "#lib/constants/iep-report-narrative.ts";
import { ReviewChainText } from "#lib/constants/class-narrative.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { SCHOOL_TIME_ZONE } from "#lib/constants/attendance.ts";
import { BadgeTone } from "#lib/constants/ui.ts";
import { formatSchoolDateTime } from "#lib/utils/school-date.ts";
import type { TrackStep } from "#lib/utils/delivery-track.ts";
import type { IepNarrative, IepNarrativeReview } from "#lib/validation/iep-report-narrative.ts";

export const isPointsPart = (part: IepNarrativePart) => IEP_POINTS_PARTS.includes(part);

// The most letters of a card, or of one of its points.
export function partMax(part: IepNarrativePart): number {
  switch (part) {
    case IepNarrativePart.NARRATIVE:
      return LIMITS.IEP_NARRATIVE_MAX;
    case IepNarrativePart.RECOMMENDATIONS:
      return LIMITS.IEP_RECOMMENDATION_MAX;
    case IepNarrativePart.HOME_SCHOOL_POINTS:
      return LIMITS.IEP_HOME_POINT_MAX;
    default:
      return LIMITS.IEP_EVIDENCE_TEXT_MAX;
  }
}

export const pointsLimit = (part: IepNarrativePart) => (part === IepNarrativePart.RECOMMENDATIONS ? LIMITS.IEP_RECOMMENDATIONS_MAX : LIMITS.IEP_POINTS_MAX);

// What a card holds, as the text of its box: points are one to a line.
export function textOf(part: IepNarrativePart, value: unknown): string {
  if (isPointsPart(part)) return Array.isArray(value) ? value.filter((row): row is string => typeof row === "string").join("\n") : "";
  return typeof value === "string" ? value : "";
}

// The value the server is given for the text of a box.
export function valueOf(part: IepNarrativePart, text: string): unknown {
  if (!isPointsPart(part)) return text.trim();
  return text.split(/\r?\n/).map((row) => row.trim()).filter((row) => row.length > 0);
}

export function problemOf(part: IepNarrativePart, text: string): string | null {
  const value = valueOf(part, text);
  if (!Array.isArray(value)) return (value as string).length > partMax(part) ? `At most ${partMax(part)} characters` : null;
  if (value.length > pointsLimit(part)) return `At most ${pointsLimit(part)} points`;
  return value.some((row) => row.length > partMax(part)) ? `A point has at most ${partMax(part)} characters` : null;
}

// A card with nothing written cannot be marked as done, except the special note of a week, which may stay empty.
export const isEmptyValue = (part: IepNarrativePart, value: unknown) => part !== IepNarrativePart.SPECIAL_NOTE && (Array.isArray(value) ? value.length === 0 : typeof value !== "string" || value.trim() === "");

export function waitingFor(review: IepNarrative["review"]): string | null {
  if (review.phase === null) return null;
  const phase = review.phases.find((row) => row.position === review.phase);
  if (!phase || (review.phases.length < 2 && phase.reviewers.length < 2)) return null;
  const approved = phase.reviewers.filter((row) => row.approved).length;
  const progress = phase.reviewers.length > 1 ? ` (${approved} of ${phase.reviewers.length} approved)` : "";
  return `${IepNarrativeText.WAITING_FOR} ${ReviewChainText.PHASE} ${review.phase + 1}${progress}`;
}

const DECISION: Record<string, string> = { SUBMITTED: "Sent for review", APPROVED: "Approved", REVISION_REQUESTED: "Revision requested" };

export function iepNarrativeTrail(reviews: readonly IepNarrativeReview[]) {
  return reviews.map((entry, index) => ({
    key: `${entry.created_at}-${index}`,
    what: `${DECISION[entry.decision] ?? entry.decision}${entry.phase !== null ? ` (${IepNarrativeText.PHASE} ${entry.phase + 1})` : ""}`,
    who: entry.actor_name,
    when: formatSchoolDateTime(entry.created_at, SCHOOL_TIME_ZONE),
    comment: entry.comment,
  }));
}

export function iepNarrativeTrack(narrative: IepNarrative): TrackStep[] {
  const done = narrative.sections.filter((row) => row.done).length;
  const total = narrative.sections.length;
  const sent = narrative.status === "EDITOR_REVIEW" || narrative.status === "APPROVED";
  const cards: TrackStep = sent || (total > 0 && done === total)
    ? { key: "cards", title: "Cards", status: "Done", tone: BadgeTone.SUCCESS, details: [`${total} of ${total} done`] }
    : { key: "cards", title: "Cards", status: "Waiting", tone: BadgeTone.INFO, details: [`${done} of ${total} done`] };
  const review: TrackStep =
    narrative.status === "APPROVED"
      ? { key: "review", title: "Review", status: "Approved", tone: BadgeTone.SUCCESS, details: [] }
      : narrative.status === "EDITOR_REVIEW"
        ? { key: "review", title: "Review", status: "Waiting", tone: BadgeTone.INFO, details: [waitingFor(narrative.review) ?? "Waiting for the reviewers"] }
        : narrative.status === "REVISION_REQUESTED"
          ? { key: "review", title: "Review", status: "Revision", tone: BadgeTone.WARNING, details: ["Sent back to the teacher"] }
          : { key: "review", title: "Review", status: narrative.blocked ? "Blocked" : "Not yet", tone: narrative.blocked ? BadgeTone.WARNING : BadgeTone.NEUTRAL, details: narrative.blocked ? [IepNarrativeText.BLOCKED] : [] };
  return [cards, review];
}
