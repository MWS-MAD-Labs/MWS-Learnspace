import { SCHOOL_TIME_ZONE } from "#lib/constants/attendance.ts";
import { IepDeliveryText, IepTimelineText } from "#lib/constants/copy.ts";
import { IepDeliveryState, IepReportStatus } from "#lib/constants/iep.ts";
import { DECISION_LABEL } from "./iep-report.ts";
import { formatSchoolDateTime, shortDateLabel } from "./school-date.ts";
import type { IepReport } from "#lib/validation/iep-report.ts";

export type TimelineStep = { key: string; title: string; detail: string; comment: string | null; done: boolean };

// Where the report stands with the guardians: sent, planned for a day, held, failed, or not planned yet. A report made before there was a
// schedule is told by whether it was published.
function guardianStep(report: Pick<IepReport, "status" | "delivery" | "publication">): TimelineStep | null {
  const delivery = report.delivery;
  const sent = (at: string, read: number, total: number): TimelineStep => ({ key: "guardians", title: IepDeliveryText.SENT, detail: `${when(at)}, ${read} ${IepDeliveryText.OF} ${total} ${IepDeliveryText.READ}`, comment: null, done: true });
  if (delivery?.state === IepDeliveryState.SENT && delivery.sent_at) return sent(delivery.sent_at, delivery.acknowledged_count, delivery.guardian_count);
  if (delivery?.state === IepDeliveryState.SCHEDULED && delivery.send_on) return { key: "guardians", title: `${IepDeliveryText.SCHEDULED} ${shortDateLabel(delivery.send_on)}`, detail: "", comment: null, done: false };
  if (delivery?.state === IepDeliveryState.HELD) return { key: "guardians", title: IepDeliveryText.HELD, detail: "", comment: null, done: false };
  if (delivery?.state === IepDeliveryState.FAILED) return { key: "guardians", title: IepDeliveryText.FAILED, detail: delivery.note ?? "", comment: null, done: false };
  if (report.publication) return sent(report.publication.published_at, report.publication.acknowledged_count, report.publication.guardian_count);
  return report.status === IepReportStatus.APPROVED ? { key: "guardians", title: IepDeliveryText.NOT_SENT, detail: "", comment: null, done: false } : null;
}

const who = (email: string) => email.split("@")[0]!;
const when = (iso: string) => formatSchoolDateTime(iso, SCHOOL_TIME_ZONE);

// The steps of a report in the order they happened: made, each send and decision with who and when, and whether the guardians have it. A step
// still to come is shown as not done, so a reader can tell where the report is.
export function reportTimeline(report: Pick<IepReport, "id" | "status" | "current" | "reviews" | "publication" | "delivery">): TimelineStep[] {
  const steps: TimelineStep[] = [
    { key: "made", title: IepTimelineText.MADE, detail: `${IepTimelineText.BY} ${who(report.current.generated_by)}, ${when(report.current.generated_at)}`, comment: null, done: true },
    ...report.reviews.map((review) => ({
      key: review.id,
      title: DECISION_LABEL[review.decision],
      detail: `${IepTimelineText.BY} ${who(review.actor)}, ${when(review.created_at)}`,
      comment: review.comment,
      done: true,
    })),
  ];
  const guardians = guardianStep(report);
  if (guardians) steps.push(guardians);
  return steps;
}

// The line the section of the delivery says: when it goes, or that it went, was held, or failed.
export function deliveryLine(delivery: NonNullable<IepReport["delivery"]>): string {
  switch (delivery.state) {
    case IepDeliveryState.SCHEDULED:
      return `${IepDeliveryText.SCHEDULED} ${delivery.send_on ? shortDateLabel(delivery.send_on) : ""}`.trim();
    case IepDeliveryState.HELD:
      return IepDeliveryText.HELD;
    case IepDeliveryState.FAILED:
      return IepDeliveryText.FAILED;
    case IepDeliveryState.SENT:
      return `${IepDeliveryText.SENT}${delivery.sent_at ? `, ${when(delivery.sent_at)}` : ""}, ${delivery.acknowledged_count} ${IepDeliveryText.OF} ${delivery.guardian_count} ${IepDeliveryText.READ}`;
    default:
      return IepDeliveryText.NOT_SENT;
  }
}
