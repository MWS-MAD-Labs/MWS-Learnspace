import { ClassReportDecision, ClassReportDeliveryState, ClassReportStatus, DECISION_LABEL, ReportReviewText } from "#lib/constants/class-report.ts";
import { IepDeliveryText } from "#lib/constants/copy.ts";
import { BadgeTone } from "#lib/constants/ui.ts";
import type { ClassReport, ReportDelivery, ReportReviewEntry } from "#lib/validation/class-report.ts";
import { type TrackStep } from "./delivery-track.ts";
import { SCHOOL_TIME_ZONE } from "#lib/constants/attendance.ts";
import { formatSchoolDateTime, shortDateLabel } from "./school-date.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { ClassReportStage } from "#lib/constants/class-report.ts";

// Whoever holds a permission of the review sees its part of the report: the coordinator and the principal their stage, the homeroom teacher the bar.
export const reviewerStages = (permissions: readonly string[]): ClassReportStage[] => [
  ...(permissions.includes(Permission.REPORT_MANAGE) ? [ClassReportStage.COORDINATOR] : []),
  ...(permissions.includes(Permission.REPORT_APPROVE) ? [ClassReportStage.DIRECTOR] : []),
];

export const canReviewReports = (permissions: readonly string[]) => reviewerStages(permissions).length > 0;


// The trail as lines to read: what was decided, by whom, when, and the reason when there is one. Newest first, as the server gives it.
export function reportTrail(reviews: readonly ReportReviewEntry[]) {
  return reviews.map((entry, index) => ({
    key: `${entry.created_at}-${index}`,
    what: DECISION_LABEL[entry.decision],
    who: entry.actor_name,
    when: formatSchoolDateTime(entry.created_at, SCHOOL_TIME_ZONE),
    comment: entry.comment,
  }));
}

// The one word and colour for where the delivery to the guardians stands.
export function classDeliveryBadge(delivery: ReportDelivery | null): { label: string; tone: BadgeTone } {
  switch (delivery?.state) {
    case ClassReportDeliveryState.SENT:
      return { label: IepDeliveryText.STATE_SENT, tone: BadgeTone.SUCCESS };
    case ClassReportDeliveryState.SCHEDULED:
      return { label: IepDeliveryText.STATE_SCHEDULED, tone: BadgeTone.INFO };
    case ClassReportDeliveryState.FAILED:
      return { label: IepDeliveryText.STATE_FAILED, tone: BadgeTone.DANGER };
    default:
      return { label: IepDeliveryText.STATE_NONE, tone: BadgeTone.NEUTRAL };
  }
}

const moment = (iso: string) => formatSchoolDateTime(iso, SCHOOL_TIME_ZONE);

// The four stops of an approved report on its way to the guardians: approved, sent to the portal, the email that says so, and read. Before the
// last approval the first stop says who the report waits for.
// The email stop for the whole class: how many of its guardians have the notice, from the count of those still waiting.
function classEmailStep(delivery: ClassReport["delivery"], sent: boolean): Pick<TrackStep, "status" | "tone" | "details"> {
  if (!sent || !delivery) return { status: IepDeliveryText.TRACK_NOT_YET, tone: BadgeTone.NEUTRAL, details: [IepDeliveryText.TRACK_AFTER_SENT] };
  const total = delivery.guardian_count;
  const delivered = Math.max(0, total - delivery.notice_waiting);
  const line = `${delivered} ${IepDeliveryText.OF} ${total} ${IepDeliveryText.TRACK_COUNT_SENT}`;
  if (total === 0) return { status: IepDeliveryText.EMAIL_NONE, tone: BadgeTone.NEUTRAL, details: [] };
  if (delivered === total) return { status: IepDeliveryText.TRACK_SUCCESS, tone: BadgeTone.SUCCESS, details: [line] };
  if (delivered > 0) return { status: IepDeliveryText.TRACK_PARTLY, tone: BadgeTone.WARNING, details: [line] };
  return { status: IepDeliveryText.TRACK_WAITING, tone: BadgeTone.INFO, details: [IepDeliveryText.EMAIL_SKIPPED] };
}

export function classDeliveryTrack(report: Pick<ClassReport, "status" | "delivery" | "reviews">): TrackStep[] {
  const delivery = report.delivery;
  const sent = delivery?.state === ClassReportDeliveryState.SENT;
  const approved = report.status === ClassReportStatus.APPROVED;
  const approval = report.reviews.find((entry) => entry.decision === ClassReportDecision.DIRECTOR_APPROVED);
  const waiting: Partial<Record<ClassReportStatus, string>> = {
    [ClassReportStatus.COORDINATOR_REVIEW]: ReportReviewText.WAITING_COORDINATOR,
    [ClassReportStatus.DIRECTOR_REVIEW]: ReportReviewText.WAITING_PRINCIPAL,
    [ClassReportStatus.REVISION_REQUESTED]: ReportReviewText.REVISION,
  };
  const first = approved
    ? { status: IepDeliveryText.TRACK_DONE, tone: BadgeTone.SUCCESS, details: approval ? [moment(approval.created_at), approval.actor_name] : [] }
    : { status: IepDeliveryText.TRACK_NOT_YET, tone: BadgeTone.NEUTRAL, details: [waiting[report.status] ?? ReportReviewText.NOT_SENT_FOR_REVIEW] };
  const portal =
    delivery?.state === ClassReportDeliveryState.SENT
      ? { status: IepDeliveryText.STATE_SENT, tone: BadgeTone.SUCCESS, details: delivery.sent_at ? [moment(delivery.sent_at)] : [] }
      : delivery?.state === ClassReportDeliveryState.SCHEDULED
        ? { status: IepDeliveryText.STATE_SCHEDULED, tone: BadgeTone.INFO, details: delivery.send_on ? [`${IepDeliveryText.TRACK_GOES_OUT} ${shortDateLabel(delivery.send_on)}`] : [] }
        : delivery?.state === ClassReportDeliveryState.FAILED
          ? { status: IepDeliveryText.STATE_FAILED, tone: BadgeTone.DANGER, details: delivery.note ? [delivery.note] : [] }
          : { status: IepDeliveryText.STATE_NONE, tone: BadgeTone.NEUTRAL, details: [] };
  const total = delivery?.guardian_count ?? 0;
  const read = delivery?.acknowledged_count ?? 0;
  const reading = !sent
    ? { status: IepDeliveryText.TRACK_NOT_YET, tone: BadgeTone.NEUTRAL, details: [IepDeliveryText.TRACK_AFTER_SENT] }
    : { status: read === total && total > 0 ? IepDeliveryText.TRACK_DONE : IepDeliveryText.TRACK_WAITING, tone: read === total && total > 0 ? BadgeTone.SUCCESS : read > 0 ? BadgeTone.INFO : BadgeTone.NEUTRAL, details: [`${read} ${IepDeliveryText.OF} ${total} ${IepDeliveryText.READ}`] };
  return [
    { key: "approved", title: IepDeliveryText.TRACK_APPROVED, ...first },
    { key: "portal", title: IepDeliveryText.TRACK_PORTAL, ...portal },
    { key: "email", title: IepDeliveryText.TRACK_EMAIL, ...classEmailStep(delivery, sent) },
    { key: "read", title: IepDeliveryText.TRACK_READ, ...reading },
  ];
}
