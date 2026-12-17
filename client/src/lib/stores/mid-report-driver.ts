import { fetchMidReport, resendMidReportNotices, sendMidReportNow } from "#lib/api/class-report-api.ts";
import { PeriodKind } from "#lib/constants/class-report.ts";
import { isPeriodKind, type NarrativeKind } from "#lib/constants/class-narrative.ts";
import { ClassReportReviewState, type ReviewDriver } from "#lib/stores/class-report-review.svelte.ts";

// The review of the Mid Semester or the Semester report of a class, reached by its semester: it goes to the guardians the same way as the monthly one.
export const periodReviewDriver = (kind: PeriodKind): ReviewDriver => ({
  load: (classId, semesterId) => fetchMidReport(classId, semesterId, kind),
  sendNow: (classId, semesterId, version) => sendMidReportNow(classId, semesterId, version, kind),
  resend: (classId, semesterId) => resendMidReportNotices(classId, semesterId, kind),
});

// The review of the report a narrative belongs to: the monthly report by its month, the Mid Semester or Semester report by its semester.
export const reviewStateOf = (kind: NarrativeKind) => new ClassReportReviewState(isPeriodKind(kind) ? periodReviewDriver(kind as unknown as PeriodKind) : undefined);
