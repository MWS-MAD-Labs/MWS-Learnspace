import { SCHOOL_TIME_ZONE } from "#lib/constants/attendance.ts";
import { IepTimelineText } from "#lib/constants/copy.ts";
import { IepReportStatus } from "#lib/constants/iep.ts";
import { DECISION_LABEL } from "./iep-report.ts";
import { formatSchoolDateTime } from "./school-date.ts";
import type { IepReport } from "#lib/validation/iep-report.ts";

export type TimelineStep = { key: string; title: string; detail: string; comment: string | null; done: boolean };

const who = (email: string) => email.split("@")[0]!;
const when = (iso: string) => formatSchoolDateTime(iso, SCHOOL_TIME_ZONE);

// The steps of a report in the order they happened: made, each send and decision with who and when, and whether the guardians have it. A step
// still to come is shown as not done, so a reader can tell where the report is.
export function reportTimeline(report: Pick<IepReport, "id" | "status" | "current" | "reviews" | "publication">): TimelineStep[] {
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
  if (report.publication) {
    const { published_at, guardian_count, acknowledged_count } = report.publication;
    steps.push({ key: "guardians", title: IepTimelineText.GUARDIANS_SENT, detail: `${when(published_at)}, ${acknowledged_count} of ${guardian_count} ${IepTimelineText.GUARDIANS_READ}`, comment: null, done: true });
  } else if (report.status === IepReportStatus.APPROVED) {
    steps.push({ key: "guardians", title: IepTimelineText.GUARDIANS_NOT_YET, detail: "", comment: null, done: false });
  }
  return steps;
}
