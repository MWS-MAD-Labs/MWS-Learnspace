import { decideMidReport, fetchMidOverview, fetchMidReport, resendMidReportNotices, sendMidReportNow, submitMidReport } from "#lib/api/class-report-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { PeriodKind } from "#lib/constants/class-report.ts";
import { isPeriodKind, type NarrativeKind } from "#lib/constants/class-narrative.ts";
import { ClassReportReviewState, type ReviewDriver } from "#lib/stores/class-report-review.svelte.ts";
import { midNotReadyRows } from "#lib/utils/mid-report.ts";

// The review of the Mid Semester or the Semester report of a class, reached by its semester: it is sent and decided as the monthly one, and goes to the guardians the same way.
export const periodReviewDriver = (kind: PeriodKind): ReviewDriver => ({
  load: (classId, semesterId) => fetchMidReport(classId, semesterId, kind),
  submit: (classId, semesterId, version) => submitMidReport(classId, semesterId, version, kind),
  decide: (classId, semesterId, stage, body) => decideMidReport(classId, semesterId, stage, body, kind),
  notReady: async (classId, semesterId) => {
    const result = await fetchMidOverview(classId, semesterId, kind);
    return result.status === LoadStatus.OK ? { status: LoadStatus.OK, data: midNotReadyRows(result.data) } : result;
  },
  sendNow: (classId, semesterId, version) => sendMidReportNow(classId, semesterId, version, kind),
  resend: (classId, semesterId) => resendMidReportNotices(classId, semesterId, kind),
});

export const midReviewDriver: ReviewDriver = periodReviewDriver(PeriodKind.MID_SEMESTER);

// The review of the report a narrative belongs to: the monthly report by its month, the Mid Semester or Semester report by its semester.
export const reviewStateOf = (kind: NarrativeKind) => new ClassReportReviewState(isPeriodKind(kind) ? periodReviewDriver(kind as unknown as PeriodKind) : undefined);
