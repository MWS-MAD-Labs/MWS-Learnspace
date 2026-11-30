import { decideMidReport, fetchMidOverview, fetchMidReport, resendMidReportNotices, sendMidReportNow, submitMidReport } from "#lib/api/class-report-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import type { ReviewDriver } from "#lib/stores/class-report-review.svelte.ts";
import { midNotReadyRows } from "#lib/utils/mid-report.ts";

// The review of the Mid Semester report of a class, reached by its semester: it is sent and decided as the monthly one, and goes to the guardians the same way.
export const midReviewDriver: ReviewDriver = {
  load: (classId, semesterId) => fetchMidReport(classId, semesterId),
  submit: (classId, semesterId, version) => submitMidReport(classId, semesterId, version),
  decide: (classId, semesterId, stage, body) => decideMidReport(classId, semesterId, stage, body),
  notReady: async (classId, semesterId) => {
    const result = await fetchMidOverview(classId, semesterId);
    return result.status === LoadStatus.OK ? { status: LoadStatus.OK, data: midNotReadyRows(result.data) } : result;
  },
  sendNow: (classId, semesterId, version) => sendMidReportNow(classId, semesterId, version),
  resend: (classId, semesterId) => resendMidReportNotices(classId, semesterId),
};
