import { IEP_POINTS_PARTS, IepNarrativePart, IepNarrativeStatus, IepNarrativeText } from "#lib/constants/iep-report-narrative.ts";
import { ReviewBlock } from "#lib/constants/class-narrative.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { SCHOOL_TIME_ZONE } from "#lib/constants/attendance.ts";
import { BadgeTone } from "#lib/constants/ui.ts";
import { phaseLabel } from "#lib/utils/class-narrative.ts";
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

const BLOCK_NOTE: Record<ReviewBlock, string> = {
  [ReviewBlock.NO_PHASES]: IepNarrativeText.NO_PHASES,
  [ReviewBlock.NO_SIGN_OFF]: IepNarrativeText.NO_SIGN_OFF,
  [ReviewBlock.NO_REVIEWER_LEFT]: IepNarrativeText.NO_REVIEWER_LEFT,
};

// Why the narrative stands still: nobody can decide on it with the reviewers, or it was not sent though every card is done.
export function narrativeNote(narrative: Pick<IepNarrative, "status" | "sections" | "review">): string | null {
  if (narrative.status === IepNarrativeStatus.EDITOR_REVIEW) return narrative.review.blocked ? BLOCK_NOTE[narrative.review.blocked] : null;
  return narrative.status === IepNarrativeStatus.DRAFT && narrative.sections.length > 0 && narrative.sections.every((row) => row.done) ? IepNarrativeText.NOT_SENT : null;
}

const DECISION: Record<string, string> = { SUBMITTED: "Sent for review", APPROVED: "Approved", REVISION_REQUESTED: "Revision requested" };

export function iepNarrativeTrail(reviews: readonly IepNarrativeReview[], phases: IepNarrative["review"]["phases"] = []) {
  return reviews.map((entry, index) => ({
    key: `${entry.created_at}-${index}`,
    what: `${DECISION[entry.decision] ?? entry.decision}${entry.phase !== null ? ` (${phaseLabel(entry.phase, phases.find((row) => row.position === entry.phase)?.name)})` : ""}`,
    who: entry.actor_name,
    when: formatSchoolDateTime(entry.created_at, SCHOOL_TIME_ZONE),
    comment: entry.comment,
  }));
}

export function iepNarrativeTrack(narrative: IepNarrative): TrackStep[] {
  const done = narrative.sections.filter((row) => row.done).length;
  const total = narrative.sections.length;
  const { status, review } = narrative;
  const approved = status === IepNarrativeStatus.APPROVED;
  const reviewing = status === IepNarrativeStatus.EDITOR_REVIEW;
  const cards: TrackStep = reviewing || approved || (total > 0 && done === total)
    ? { key: "cards", title: "Cards", status: "Done", tone: BadgeTone.SUCCESS, details: [`${total} of ${total} done`] }
    : { key: "cards", title: "Cards", status: "Waiting", tone: BadgeTone.INFO, details: [`${done} of ${total} done`] };
  // A step for each phase; one for the review while none are set.
  const phases = review.phases.length > 0 ? review.phases : [{ position: 0, name: "Review", reviewers: [] }];
  const steps = phases.map((phase): TrackStep => {
    const step = { key: `phase-${phase.position}`, title: phaseLabel(phase.position, phase.name) };
    const names = phase.reviewers.map((row) => row.name);
    if (approved || (reviewing && phase.position < (review.phase ?? 0))) return { ...step, status: "Approved", tone: BadgeTone.SUCCESS, details: names };
    if (reviewing && phase.position === (review.phase ?? 0)) return { ...step, status: "Waiting", tone: review.blocked ? BadgeTone.WARNING : BadgeTone.INFO, details: names.length > 0 ? phase.reviewers.map((row) => (row.approved ? `${row.name} (approved)` : row.name)) : ["No reviewer set"] };
    if (status === IepNarrativeStatus.REVISION_REQUESTED && phase === phases[0]) return { ...step, status: "Revision", tone: BadgeTone.WARNING, details: ["Sent back to the teacher"] };
    return { ...step, status: "Not yet", tone: BadgeTone.NEUTRAL, details: names };
  });
  return [cards, ...steps];
}
