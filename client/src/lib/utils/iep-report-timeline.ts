import { SCHOOL_TIME_ZONE } from "#lib/constants/attendance.ts";
import { IepDeliveryText, IepTimelineText } from "#lib/constants/copy.ts";
import { IepDeliveryState, IepNoticeState, IepReportStatus, IepReviewDecision } from "#lib/constants/iep.ts";
import { DECISION_LABEL } from "./iep-report.ts";
import { formatSchoolDateTime, shortDateLabel } from "./school-date.ts";
import type { IepPublicationList, IepReport } from "#lib/validation/iep-report.ts";
import { BadgeTone } from "#lib/constants/ui.ts";
import { displayRole } from "./user.ts";

export type IepPerson = IepReport["current"]["generated_by"];

// One step of a report: what it was, who did it and when (a step still to come has neither), and what was said with it.
export type TimelineStep = { key: string; title: string; person: IepPerson | null; when: string; detail: string; comment: string | null; done: boolean };

// Where the report stands with the guardians: sent, planned for a day, held, failed, or not planned yet. A report made before there was a
// schedule is told by whether it was published.
function guardianStep(report: Pick<IepReport, "status" | "delivery" | "publication">): TimelineStep | null {
  const delivery = report.delivery;
  const sent = (at: string, read: number, total: number, by: IepPerson | null): TimelineStep => ({ key: "guardians", title: IepDeliveryText.SENT, person: by, when: when(at), detail: `${read} ${IepDeliveryText.OF} ${total} ${IepDeliveryText.READ}`, comment: null, done: true });
  if (delivery?.state === IepDeliveryState.SENT && delivery.sent_at) return sent(delivery.sent_at, delivery.acknowledged_count, delivery.guardian_count, report.publication?.published_by ?? null);
  if (delivery?.state === IepDeliveryState.SCHEDULED && delivery.send_on) return { key: "guardians", title: `${IepDeliveryText.SCHEDULED} ${shortDateLabel(delivery.send_on)}`, person: null, when: "", detail: "", comment: null, done: false };
  if (delivery?.state === IepDeliveryState.HELD) return { key: "guardians", title: IepDeliveryText.HELD, person: null, when: "", detail: "", comment: null, done: false };
  if (delivery?.state === IepDeliveryState.FAILED) return { key: "guardians", title: IepDeliveryText.FAILED, person: null, when: "", detail: delivery.note ?? "", comment: null, done: false };
  if (report.publication) return sent(report.publication.published_at, report.publication.acknowledged_count, report.publication.guardian_count, report.publication.published_by);
  return report.status === IepReportStatus.APPROVED ? { key: "guardians", title: IepDeliveryText.NOT_SENT, person: null, when: "", detail: "", comment: null, done: false } : null;
}

const when = (iso: string) => formatSchoolDateTime(iso, SCHOOL_TIME_ZONE);

// The steps of a report in the order they happened: made, each send and decision with who and when, and whether the guardians have it. A step
// still to come is shown as not done, so a reader can tell where the report is.
export function reportTimeline(report: Pick<IepReport, "id" | "status" | "current" | "reviews" | "publication" | "delivery">): TimelineStep[] {
  const steps: TimelineStep[] = [
    { key: "made", title: IepTimelineText.MADE, person: report.current.generated_by, when: when(report.current.generated_at), detail: "", comment: null, done: true },
    ...report.reviews.map((review) => ({
      key: review.id,
      title: DECISION_LABEL[review.decision],
      person: review.actor,
      when: when(review.created_at),
      detail: "",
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

// One guardian of a publication as the table of the delivery says it: what became of the email, and whether they read the report.
export type DeliveryGuardianRow = { id: string; name: string; relationship: string; email: string; read: string };

export function deliveryGuardianRows(guardians: IepPublicationList["items"][number]["guardians"]): DeliveryGuardianRow[] {
  return guardians.map((guardian) => ({
    id: guardian.id,
    name: guardian.full_name,
    relationship: displayRole(guardian.relationship),
    email: !guardian.notice
      ? IepDeliveryText.EMAIL_NONE
      : guardian.notice.state === IepNoticeState.SENT
        ? `${IepDeliveryText.EMAIL_SENT}, ${when(guardian.notice.at)}`
        : guardian.notice.state === IepNoticeState.FAILED
          ? `${IepDeliveryText.EMAIL_FAILED}${guardian.notice.error ? `: ${guardian.notice.error}` : ""}`
          : IepDeliveryText.EMAIL_SKIPPED,
    read: guardian.acknowledged_at ? when(guardian.acknowledged_at) : IepDeliveryText.NOT_READ,
  }));
}

// The one word and colour for where the delivery stands: a report published by hand, before there was a schedule, counts as sent.
export function deliveryBadge(report: Pick<IepReport, "delivery" | "publication">): { label: IepDeliveryText; tone: BadgeTone } {
  const state = report.delivery?.state ?? (report.publication ? IepDeliveryState.SENT : null);
  switch (state) {
    case IepDeliveryState.SENT:
      return { label: IepDeliveryText.STATE_SENT, tone: BadgeTone.SUCCESS };
    case IepDeliveryState.SCHEDULED:
      return { label: IepDeliveryText.STATE_SCHEDULED, tone: BadgeTone.INFO };
    case IepDeliveryState.HELD:
      return { label: IepDeliveryText.STATE_HELD, tone: BadgeTone.WARNING };
    case IepDeliveryState.FAILED:
      return { label: IepDeliveryText.STATE_FAILED, tone: BadgeTone.DANGER };
    default:
      return { label: IepDeliveryText.STATE_NONE, tone: BadgeTone.NEUTRAL };
  }
}

// One stop on the way of a report to the guardians: what it is, one word of where it stands, and the line that says more.
export type TrackStep = { key: string; title: IepDeliveryText; status: IepDeliveryText; tone: BadgeTone; detail: string };

type Guardians = IepPublicationList["items"][number]["guardians"];

const APPROVED_BY: IepReviewDecision[] = [IepReviewDecision.COORDINATOR_APPROVED, IepReviewDecision.DIRECTOR_APPROVED];

// What became of the email to the guardians of a publication, in one word and one line.
function emailStep(guardians: Guardians, sent: boolean): Pick<TrackStep, "status" | "tone" | "detail"> {
  if (!sent) return { status: IepDeliveryText.TRACK_NOT_YET, tone: BadgeTone.NEUTRAL, detail: IepDeliveryText.TRACK_AFTER_SENT };
  const notices = guardians.map((guardian) => guardian.notice);
  if (guardians.length === 0 || notices.some((notice) => notice === null)) return { status: IepDeliveryText.EMAIL_NONE, tone: BadgeTone.NEUTRAL, detail: "" };
  const count = (state: IepNoticeState) => notices.filter((notice) => notice?.state === state).length;
  const total = guardians.length;
  const failed = count(IepNoticeState.FAILED);
  const delivered = count(IepNoticeState.SENT);
  const reason = guardians.find((guardian) => guardian.notice?.state === IepNoticeState.FAILED)?.notice?.error ?? "";
  if (failed === total) return { status: IepDeliveryText.EMAIL_FAILED, tone: BadgeTone.DANGER, detail: reason };
  if (failed > 0) return { status: IepDeliveryText.TRACK_PARTLY, tone: BadgeTone.WARNING, detail: `${delivered} ${IepDeliveryText.OF} ${total} ${IepDeliveryText.TRACK_COUNT_SENT}${reason ? `, ${reason}` : ""}` };
  if (delivered === total) return { status: IepDeliveryText.TRACK_SUCCESS, tone: BadgeTone.SUCCESS, detail: `${delivered} ${IepDeliveryText.OF} ${total} ${IepDeliveryText.TRACK_COUNT_SENT}` };
  if (delivered > 0) return { status: IepDeliveryText.TRACK_PARTLY, tone: BadgeTone.WARNING, detail: `${delivered} ${IepDeliveryText.OF} ${total} ${IepDeliveryText.TRACK_COUNT_SENT}, ${IepDeliveryText.TRACK_PORTAL_CLOSED}` };
  return { status: IepDeliveryText.TRACK_WAITING, tone: BadgeTone.INFO, detail: IepDeliveryText.EMAIL_SKIPPED };
}

// The four stops of an approved report on its way to the guardians, like the stops of a parcel: approved, sent to the portal, the email that
// says so, and read. Each says where it stands in one word, so it is seen at once which stop did not go well.
export function deliveryTrack(report: Pick<IepReport, "delivery" | "publication" | "reviews">, guardians: Guardians): TrackStep[] {
  const approval = [...report.reviews].reverse().find((review) => APPROVED_BY.includes(review.decision));
  const state = report.delivery?.state ?? (report.publication ? IepDeliveryState.SENT : null);
  const sentAt = report.delivery?.sent_at ?? report.publication?.published_at ?? null;
  const sent = state === IepDeliveryState.SENT;
  const portal: Pick<TrackStep, "status" | "tone" | "detail"> =
    state === IepDeliveryState.SENT
      ? { status: IepDeliveryText.STATE_SENT, tone: BadgeTone.SUCCESS, detail: [sentAt ? when(sentAt) : "", report.publication?.published_by.name ?? ""].filter(Boolean).join(", ") }
      : state === IepDeliveryState.SCHEDULED
        ? { status: IepDeliveryText.STATE_SCHEDULED, tone: BadgeTone.INFO, detail: report.delivery?.send_on ? `${IepDeliveryText.TRACK_GOES_OUT} ${shortDateLabel(report.delivery.send_on)}` : "" }
        : state === IepDeliveryState.HELD
          ? { status: IepDeliveryText.STATE_HELD, tone: BadgeTone.WARNING, detail: "" }
          : state === IepDeliveryState.FAILED
            ? { status: IepDeliveryText.STATE_FAILED, tone: BadgeTone.DANGER, detail: report.delivery?.note ?? "" }
            : { status: IepDeliveryText.STATE_NONE, tone: BadgeTone.NEUTRAL, detail: "" };
  const total = report.publication?.guardian_count ?? report.delivery?.guardian_count ?? 0;
  const read = report.publication?.acknowledged_count ?? report.delivery?.acknowledged_count ?? 0;
  const reading: Pick<TrackStep, "status" | "tone" | "detail"> = !sent
    ? { status: IepDeliveryText.TRACK_NOT_YET, tone: BadgeTone.NEUTRAL, detail: IepDeliveryText.TRACK_AFTER_SENT }
    : { status: read === total && total > 0 ? IepDeliveryText.TRACK_DONE : IepDeliveryText.TRACK_WAITING, tone: read === total && total > 0 ? BadgeTone.SUCCESS : read > 0 ? BadgeTone.INFO : BadgeTone.NEUTRAL, detail: `${read} ${IepDeliveryText.OF} ${total} ${IepDeliveryText.READ}` };
  return [
    { key: "approved", title: IepDeliveryText.TRACK_APPROVED, status: IepDeliveryText.TRACK_DONE, tone: BadgeTone.SUCCESS, detail: approval ? [when(approval.created_at), approval.actor.name].join(", ") : "" },
    { key: "portal", title: IepDeliveryText.TRACK_PORTAL, ...portal },
    { key: "email", title: IepDeliveryText.TRACK_EMAIL, ...emailStep(guardians, sent) },
    { key: "read", title: IepDeliveryText.TRACK_READ, ...reading },
  ];
}
