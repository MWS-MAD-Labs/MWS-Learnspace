import { DECISION_LABEL } from "#lib/constants/class-report.ts";
import type { ReportReviewEntry } from "#lib/validation/class-report.ts";
import { SCHOOL_TIME_ZONE } from "#lib/constants/attendance.ts";
import { formatSchoolDateTime } from "./school-date.ts";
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
