import { ClassReportErrorMessage, PERIOD_KIND, PERIOD_KINDS } from "../constants/class-report";
import { LIMITS } from "../constants/limits";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { AttendanceController } from "../controller/attendance-controller";
import { ClassController } from "../controller/class-controller";
import { ClassReportController } from "../controller/class-report-controller";
import { MidSemesterReportController } from "../controller/mid-semester-report-controller";
import { authMiddleware } from "../middleware/auth-middleware";
import { requirePermission, requireAnyPermission } from "../middleware/permission-middleware";
import { readLimiterMiddleware, writeLimiterMiddleware } from "../middleware/rate-limiter";
import { Permission } from "../permissions";
import { ClassNarrativeController } from "../controller/class-narrative-controller";
import { ReviewChainController } from "../controller/review-chain-controller";
import { ClassReportKind } from "../generated/prisma/client";
import type { AuthVariables } from "../type/hono-context";

export const classRouter = new Hono<{ Variables: AuthVariables }>();

// Limiter per route, because reads and writes use different buckets.
const canUse = [authMiddleware, requirePermission(Permission.USE)] as const;

classRouter.get("/", readLimiterMiddleware, ...canUse, (c) => ClassController.list(c));

classRouter.get("/:id/students", readLimiterMiddleware, ...canUse, (c) => ClassController.listStudents(c));

classRouter.get("/:id/report-subjects", readLimiterMiddleware, ...canUse, (c) => ClassReportController.classSubjects(c));
classRouter.get("/:id/review-chain", readLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_MANAGE), (c) => ReviewChainController.classGet(c));
classRouter.get("/:id/review-candidates", readLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_MANAGE), (c) => ReviewChainController.classCandidates(c));
classRouter.put("/:id/review-chain", writeLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_MANAGE), (c) => ReviewChainController.classSet(c));

classRouter.get("/:id/report-progress", readLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_READ), (c) => ClassReportController.progress(c));

classRouter.get("/:id/monthly-reports/:month", readLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_READ), (c) => ClassReportController.report(c));

classRouter.put("/:id/monthly-reports/:month/delivery", writeLimiterMiddleware, authMiddleware, requireAnyPermission(Permission.REPORT_WRITE, Permission.REPORT_MANAGE), (c) => ClassReportController.delivery(c));

classRouter.post("/:id/monthly-reports/:month/notices/resend", writeLimiterMiddleware, authMiddleware, requireAnyPermission(Permission.REPORT_WRITE, Permission.REPORT_MANAGE), (c) => ClassReportController.resendNotices(c));

classRouter.get("/:id/monthly-reports/:month/students/:student_id/publications", readLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_READ), (c) => ClassReportController.publications(c));

classRouter.get("/:id/monthly-reports/:month/overview", readLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_READ), (c) => ClassReportController.overview(c));

classRouter.post(
  "/:id/monthly-reports/:month/students/:student_id/photos",
  writeLimiterMiddleware,
  bodyLimit({ maxSize: LIMITS.IEP_ATTACHMENT_BYTES_MAX + 16 * 1024, onError: (c) => c.json({ errors: ClassReportErrorMessage.PHOTO_TOO_BIG }, 413) }),
  authMiddleware,
  requirePermission(Permission.REPORT_WRITE),
  (c) => ClassReportController.uploadPhoto(c),
);

classRouter.delete("/:id/monthly-reports/:month/students/:student_id/photos/:photo_id", writeLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_WRITE), (c) => ClassReportController.removePhoto(c));

classRouter.put("/:id/monthly-reports/:month/students/:student_id/photos/:photo_id/main", writeLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_WRITE), (c) => ClassReportController.mainPhoto(c));

classRouter.get("/:id/monthly-reports/:month/students/:student_id/photos/:photo_id", readLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_READ), (c) => ClassReportController.photo(c));

classRouter.get("/:id/monthly-reports/:month/students/:student_id/sheet", readLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_READ), (c) => ClassReportController.sheet(c));

classRouter.get("/:id/monthly-reports/:month/students/:student_id/sheet/pdf", readLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_READ), (c) => ClassReportController.sheetPdf(c));

classRouter.get("/:id/monthly-reports/:month/students/:student_id", readLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_READ), (c) => ClassReportController.student(c));

// The narrative of a class, for the three kinds of report: a month, or a semester for the Mid Semester and the Semester report.
const narrativeBases: [ClassReportKind, string][] = [[ClassReportKind.MONTHLY, "/:id/monthly-reports/:month"], ...PERIOD_KINDS.map((kind): [ClassReportKind, string] => [kind, `/:id/${PERIOD_KIND[kind].segment}/:semester_id`])];
classRouter.get("/:id/narratives/status", readLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_READ), new ClassNarrativeController(ClassReportKind.MONTHLY).statuses);
for (const [kind, base] of narrativeBases) {
  const narrative = new ClassNarrativeController(kind);
  classRouter.get(`${base}/narrative`, readLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_READ), narrative.get);
  classRouter.get(`${base}/narrative/reviews`, readLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_READ), narrative.reviews);
  classRouter.post(`${base}/narrative/revision-items/:review_id/:item_index`, writeLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_WRITE), narrative.resolveRevision);
  classRouter.post(`${base}/narrative/revision-items/:review_id/:item_index/close`, writeLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_READ), narrative.closeRevision);
  classRouter.put(`${base}/narrative/subjects/:subject_id`, writeLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_WRITE), narrative.saveSubject);
  if (kind === ClassReportKind.MONTHLY) classRouter.delete(`${base}/narrative/subjects/:subject_id`, writeLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_WRITE), narrative.removeLearningObjective);
  if (kind === ClassReportKind.MONTHLY) classRouter.post(`${base}/narrative/learning-objectives`, writeLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_WRITE), narrative.addLearningObjective);
  classRouter.post(`${base}/narrative/subjects/:subject_id/done`, writeLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_WRITE), narrative.done);
  if (kind === ClassReportKind.MONTHLY) classRouter.post(`${base}/narrative/subjects/:subject_id/no-learning-objectives`, writeLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_WRITE), narrative.noLearningObjectives);
  classRouter.post(`${base}/narrative/subjects/:subject_id/reopen`, writeLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_WRITE), narrative.reopen);
  classRouter.post(`${base}/narrative/events`, writeLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_WRITE), narrative.addEvent);
  classRouter.put(`${base}/narrative/events/:event_id`, writeLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_WRITE), narrative.saveEvent);
  classRouter.delete(`${base}/narrative/events/:event_id`, writeLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_WRITE), narrative.removeEvent);
  classRouter.post(`${base}/narrative/events/:event_id/done`, writeLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_WRITE), narrative.eventDone);
  classRouter.post(`${base}/narrative/events/:event_id/reopen`, writeLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_WRITE), narrative.eventReopen);
  classRouter.put(`${base}/narrative/summary`, writeLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_WRITE), narrative.saveSummary);
  classRouter.post(`${base}/narrative/summary/done`, writeLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_WRITE), narrative.summaryDone);
  classRouter.post(`${base}/narrative/photos/done`, writeLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_WRITE), narrative.photosDone);
  classRouter.post(`${base}/narrative/photos/reopen`, writeLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_WRITE), narrative.photosReopen);
  classRouter.post(`${base}/narrative/summary/reopen`, writeLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_WRITE), narrative.summaryReopen);
  classRouter.post(`${base}/narrative/decision`, writeLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_READ), narrative.decide);
  classRouter.post(`${base}/narrative/return`, writeLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_READ), narrative.returnToDraft);
  classRouter.get(`${base}/custom-edits`, readLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_READ), narrative.list);
  classRouter.put(`${base}/students/:student_id/custom`, writeLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_WRITE), narrative.edit);
  classRouter.post(`${base}/students/:student_id/custom/reset`, writeLimiterMiddleware, authMiddleware, requireAnyPermission(Permission.REPORT_WRITE, Permission.REPORT_MANAGE), narrative.reset);
}


// The Mid Semester report of a class: the same review as the monthly one, by the pillars of the philosophy of the school.
// Mounted for both: the Mid Semester report and the Semester report are written, reviewed and shared the same way.
for (const periodKind of PERIOD_KINDS) {
  const MID = `/:id/${PERIOD_KIND[periodKind].segment}/:semester_id`;
  classRouter.get(MID, readLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_READ), (c) => MidSemesterReportController.get(c));
  classRouter.get(`${MID}/overview`, readLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_READ), (c) => MidSemesterReportController.overview(c));
  classRouter.get(`${MID}/students/:student_id`, readLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_READ), (c) => MidSemesterReportController.student(c));
  classRouter.post(
    `${MID}/students/:student_id/photos/:slot`,
    writeLimiterMiddleware,
    bodyLimit({ maxSize: LIMITS.IEP_ATTACHMENT_BYTES_MAX + 16 * 1024, onError: (c) => c.json({ errors: ClassReportErrorMessage.PHOTO_TOO_BIG }, 413) }),
    authMiddleware,
    requirePermission(Permission.REPORT_WRITE),
    (c) => MidSemesterReportController.uploadMain(c),
  );
  classRouter.delete(`${MID}/students/:student_id/photos/:slot`, writeLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_WRITE), (c) => MidSemesterReportController.removeMain(c));
  classRouter.get(`${MID}/students/:student_id/photos/:slot`, readLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_READ), (c) => MidSemesterReportController.mainPhoto(c));
  classRouter.get(`${MID}/students/:student_id/sheet`, readLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_READ), (c) => MidSemesterReportController.sheet(c));
  classRouter.get(`${MID}/students/:student_id/sheet/pdf`, readLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_READ), (c) => MidSemesterReportController.sheetPdf(c));
  classRouter.post(
    `${MID}/students/:student_id/activities/:subject_id/photos`,
    writeLimiterMiddleware,
    bodyLimit({ maxSize: LIMITS.IEP_ATTACHMENT_BYTES_MAX + 16 * 1024, onError: (c) => c.json({ errors: ClassReportErrorMessage.PHOTO_TOO_BIG }, 413) }),
    authMiddleware,
    requirePermission(Permission.REPORT_WRITE),
    (c) => MidSemesterReportController.uploadPhoto(c),
  );
  classRouter.delete(`${MID}/students/:student_id/activities/:subject_id/photos/:photo_id`, writeLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_WRITE), (c) => MidSemesterReportController.removePhoto(c));
  classRouter.get(`${MID}/students/:student_id/activities/:subject_id/photos/:photo_id`, readLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_READ), (c) => MidSemesterReportController.photo(c));
  classRouter.post(
    `${MID}/students/:student_id/events/:event_id/photos`,
    writeLimiterMiddleware,
    bodyLimit({ maxSize: LIMITS.IEP_ATTACHMENT_BYTES_MAX + 16 * 1024, onError: (c) => c.json({ errors: ClassReportErrorMessage.PHOTO_TOO_BIG }, 413) }),
    authMiddleware,
    requirePermission(Permission.REPORT_WRITE),
    (c) => MidSemesterReportController.uploadEventPhoto(c),
  );
  classRouter.delete(`${MID}/students/:student_id/events/:event_id/photos/:photo_id`, writeLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_WRITE), (c) => MidSemesterReportController.removeEventPhoto(c));
  classRouter.get(`${MID}/students/:student_id/events/:event_id/photos/:photo_id`, readLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_READ), (c) => MidSemesterReportController.eventPhoto(c));
  classRouter.put(`${MID}/students/:student_id/health`, writeLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_WRITE), (c) => MidSemesterReportController.saveHealth(c));
  classRouter.post(`${MID}/students/:student_id/health/refresh`, writeLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_WRITE), (c) => MidSemesterReportController.refreshHealth(c));
  classRouter.put(`${MID}/delivery`, writeLimiterMiddleware, authMiddleware, requireAnyPermission(Permission.REPORT_WRITE, Permission.REPORT_MANAGE), (c) => MidSemesterReportController.delivery(c));
  classRouter.post(`${MID}/notices/resend`, writeLimiterMiddleware, authMiddleware, requireAnyPermission(Permission.REPORT_WRITE, Permission.REPORT_MANAGE), (c) => MidSemesterReportController.resendNotices(c));
  classRouter.get(`${MID}/students/:student_id/publications`, readLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_READ), (c) => MidSemesterReportController.publications(c));
}

classRouter.get("/:id/roster", readLimiterMiddleware, ...canUse, (c) => ClassController.roster(c));

classRouter.get("/:id/attention", readLimiterMiddleware, ...canUse, (c) => ClassController.attention(c));
classRouter.get("/:id/subjects", readLimiterMiddleware, ...canUse, (c) => ClassController.subjects(c));
classRouter.get("/:id/teachers", readLimiterMiddleware, ...canUse, (c) => ClassController.teachers(c));

classRouter.get("/:id/attendance", readLimiterMiddleware, ...canUse, (c) => AttendanceController.getDay(c));

classRouter.put("/:id/attendance", writeLimiterMiddleware, ...canUse, (c) => AttendanceController.save(c));

classRouter.post("/:id/attendance/corrections", writeLimiterMiddleware, ...canUse, (c) => AttendanceController.requestCorrection(c));

classRouter.get("/:id/attendance/history", readLimiterMiddleware, ...canUse, (c) => AttendanceController.history(c));

classRouter.get("/:id/attendance/recap", readLimiterMiddleware, ...canUse, (c) => AttendanceController.recap(c));
