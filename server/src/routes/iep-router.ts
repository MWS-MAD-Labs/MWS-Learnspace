import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { LIMITS } from "../constants/limits";
import { IepController } from "../controller/iep-controller";
import { IepProgramController } from "../controller/iep-program-controller";
import { IepNarrativeController } from "../controller/iep-narrative-controller";
import { IepReportNarrativeController } from "../controller/iep-report-narrative-controller";
import { authMiddleware } from "../middleware/auth-middleware";
import {
  requireAnyPermission,
  requirePermission,
} from "../middleware/permission-middleware";
import {
  readLimiterMiddleware,
  writeLimiterMiddleware,
} from "../middleware/rate-limiter";
import { IepErrorMessage } from "../constants/iep";
import { Permission } from "../permissions";
import type { AuthVariables } from "../type/hono-context";

// The form around the file: a few fields and the boundaries.
const ATTACHMENT_FORM_OVERHEAD = 16 * 1024;

export const iepRouter = new Hono<{ Variables: AuthVariables }>();

const canRead = [
  authMiddleware,
  requirePermission(Permission.USE, Permission.IEP_READ),
] as const;
// Writing a goal, evidence or a report is for the SE teacher of the student; the service checks which students.
const canWrite = [
  authMiddleware,
  requirePermission(Permission.USE, Permission.IEP_WRITE),
] as const;
// The counts of the lists of the coordinator and the director; the queue of the reports a reviewer waits on is open to everyone who reads the IEP.
const canReview = [
  authMiddleware,
  requirePermission(Permission.USE),
  requireAnyPermission(Permission.IEP_MANAGE, Permission.IEP_APPROVE),
] as const;
const canManageWeeks = [
  authMiddleware,
  requirePermission(Permission.USE, Permission.IEP_CALENDAR),
] as const;
// A section of an IEP of a semester is written by the SE teacher; the consent is recorded by the SE teacher or the coordinator. The service says which.
const canEditProgram = [
  authMiddleware,
  requirePermission(Permission.USE),
  requireAnyPermission(Permission.IEP_WRITE, Permission.IEP_MANAGE, Permission.IEP_APPROVE),
] as const;
const canManage = [
  authMiddleware,
  requirePermission(Permission.USE, Permission.IEP_MANAGE),
] as const;

iepRouter.get("/students", readLimiterMiddleware, ...canRead, (c) =>
  IepController.list(c),
);
iepRouter.get("/students/:id", readLimiterMiddleware, ...canRead, (c) =>
  IepController.get(c),
);
iepRouter.get("/students/:id/plans", readLimiterMiddleware, ...canRead, (c) =>
  IepController.plans(c),
);
iepRouter.get("/weeks", readLimiterMiddleware, ...canRead, (c) =>
  IepController.weeks(c),
);
iepRouter.put("/weeks/:id", writeLimiterMiddleware, ...canManageWeeks, (c) =>
  IepController.updateWeek(c),
);
iepRouter.get("/plans/:id", readLimiterMiddleware, ...canRead, (c) =>
  IepController.getPlan(c),
);
// The students of the SE teacher together: the charts of the overview, and the plan of a month written for many of them at once.
iepRouter.get("/overview", readLimiterMiddleware, ...canRead, (c) => IepController.overview(c));
iepRouter.get("/work", readLimiterMiddleware, ...canWrite, (c) =>
  IepController.work(c),
);
// Private files of the weekly evidence: added and taken away by the SE teacher, read by the staff of the student.
iepRouter.post(
  "/plans/:id/evidence/attachments",
  writeLimiterMiddleware,
  bodyLimit({ maxSize: LIMITS.IEP_ATTACHMENT_BYTES_MAX + ATTACHMENT_FORM_OVERHEAD, onError: (c) => c.json({ errors: IepErrorMessage.ATTACHMENT_TOO_BIG }, 413) }),
  ...canWrite,
  (c) => IepController.uploadAttachment(c),
);
iepRouter.get("/week-photos", readLimiterMiddleware, ...canRead, (c) => IepController.weekPhotos(c));
iepRouter.post(
  "/week-photos",
  writeLimiterMiddleware,
  bodyLimit({ maxSize: LIMITS.IEP_ATTACHMENT_BYTES_MAX + ATTACHMENT_FORM_OVERHEAD, onError: (c) => c.json({ errors: IepErrorMessage.ATTACHMENT_TOO_BIG }, 413) }),
  ...canWrite,
  (c) => IepController.uploadWeekPhoto(c),
);
iepRouter.put("/week-photos/students", writeLimiterMiddleware, ...canWrite, (c) => IepController.retagWeekPhoto(c));
iepRouter.delete("/week-photos", writeLimiterMiddleware, ...canWrite, (c) => IepController.removeWeekPhoto(c));
iepRouter.get("/attachments/:id", readLimiterMiddleware, ...canRead, (c) => IepController.downloadAttachment(c));
iepRouter.delete("/attachments/:id", writeLimiterMiddleware, ...canWrite, (c) => IepController.removeAttachment(c));
iepRouter.get("/queue-counts", readLimiterMiddleware, ...canReview, (c) =>
  IepController.queueCounts(c),
);
iepRouter.put("/notes/:id/resolve", writeLimiterMiddleware, ...canWrite, (c) =>
  IepController.resolveNote(c),
);
iepRouter.delete("/notes/:id", writeLimiterMiddleware, ...canManage, (c) =>
  IepController.withdrawNote(c),
);
iepRouter.get("/week-submit", readLimiterMiddleware, ...canRead, (c) => IepController.weekSubmitStatus(c));
iepRouter.post("/week-submit", writeLimiterMiddleware, ...canWrite, (c) => IepController.submitWeek(c));
iepRouter.get("/week-review", readLimiterMiddleware, ...canManage, (c) => IepController.weekReviewStatus(c));
iepRouter.post("/week-review/decision", writeLimiterMiddleware, ...canManage, (c) => IepController.decideWeekReview(c));
iepRouter.get("/week-scores", readLimiterMiddleware, ...canRead, (c) => IepController.scoreBoard(c));
iepRouter.put("/week-scores", writeLimiterMiddleware, ...canWrite, (c) => IepController.saveScores(c));
iepRouter.get("/plans/:id/weeks/:week/goals", readLimiterMiddleware, ...canRead, (c) => IepController.weekGoals(c));
iepRouter.post("/plans/:id/weeks/:week/goals", writeLimiterMiddleware, ...canWrite, (c) => IepController.pickWeekGoals(c));
iepRouter.delete("/goals/:id", writeLimiterMiddleware, ...canWrite, (c) =>
  IepController.deleteGoal(c),
);
iepRouter.post("/goals/:id/reopen", writeLimiterMiddleware, ...canManage, (c) =>
  IepController.reopenGoal(c),
);
iepRouter.put("/goals/:id/review", writeLimiterMiddleware, ...canManage, (c) =>
  IepController.reviewGoal(c),
);

iepRouter.get("/plans/:id/evidence/weeks", readLimiterMiddleware, ...canRead, (c) =>
  IepController.evidenceWeeks(c),
);
iepRouter.get("/plans/:id/evidence", readLimiterMiddleware, ...canRead, (c) =>
  IepController.evidence(c),
);
iepRouter.put(
  "/plans/:id/evidence",
  writeLimiterMiddleware,
  ...canWrite,
  (c) => IepController.saveEvidence(c),
);
iepRouter.get("/plans/:id/evidence/versions", readLimiterMiddleware, ...canRead, (c) =>
  IepController.evidenceVersions(c),
);
iepRouter.get("/plans/:id/evidence/versions/:number", readLimiterMiddleware, ...canRead, (c) =>
  IepController.evidenceVersion(c),
);
iepRouter.post(
  "/plans/:id/evidence/versions/:number/restore",
  writeLimiterMiddleware,
  ...canWrite,
  (c) => IepController.restoreEvidence(c),
);
iepRouter.post(
  "/plans/:id/evidence/submit",
  writeLimiterMiddleware,
  ...canWrite,
  (c) => IepController.submitEvidence(c),
);
iepRouter.delete(
  "/plans/:id/evidence",
  writeLimiterMiddleware,
  ...canWrite,
  (c) => IepController.discardEvidence(c),
);
iepRouter.post(
  "/plans/:id/evidence/reopen",
  writeLimiterMiddleware,
  ...canManage,
  (c) => IepController.reopenEvidence(c),
);

// Where each document of the IEP of each student stands, and the ones that wait for the person.
iepRouter.get("/report-tracker", readLimiterMiddleware, ...canEditProgram, (c) => IepController.reportTracker(c));
iepRouter.get("/report-waiting", readLimiterMiddleware, ...canEditProgram, (c) => IepController.reportWaiting(c));
// Reports: the queue first, so "report-queue" is never read as an id.
iepRouter.get("/report-queue/periods", readLimiterMiddleware, ...canRead, (c) => IepController.reportPeriods(c));
iepRouter.get("/report-queue", readLimiterMiddleware, ...canRead, (c) =>
  IepController.reportQueue(c),
);
iepRouter.get("/plans/:id/progress", readLimiterMiddleware, ...canRead, (c) =>
  IepController.progress(c),
);
iepRouter.get("/students/:id/progress", readLimiterMiddleware, ...canRead, (c) =>
  IepController.studentProgress(c),
);
iepRouter.get("/plans/:id/coverage", readLimiterMiddleware, ...canRead, (c) =>
  IepController.reportCoverage(c),
);
iepRouter.get("/students/:id/reports", readLimiterMiddleware, ...canRead, (c) =>
  IepController.reports(c),
);
iepRouter.delete("/reports/:id", writeLimiterMiddleware, ...canWrite, (c) =>
  IepController.deleteReport(c),
);
iepRouter.get("/reports/:id", readLimiterMiddleware, ...canRead, (c) =>
  IepController.report(c),
);
// The narrative of a report: the SE teacher writes its cards, the reviewers of the phases of the unit decide (the service checks who may).
iepRouter.get("/reports/:id/narrative", readLimiterMiddleware, ...canRead, (c) => IepReportNarrativeController.get(c));
iepRouter.get("/reports/:id/narrative/reviews", readLimiterMiddleware, ...canRead, (c) => IepReportNarrativeController.reviews(c));
iepRouter.put("/reports/:id/narrative/sections/:part", writeLimiterMiddleware, ...canWrite, (c) => IepReportNarrativeController.save(c));
iepRouter.post("/reports/:id/narrative/sections/:part/done", writeLimiterMiddleware, ...canWrite, (c) => IepReportNarrativeController.done(c));
iepRouter.post("/reports/:id/narrative/sections/:part/reopen", writeLimiterMiddleware, ...canWrite, (c) => IepReportNarrativeController.reopen(c));
iepRouter.post("/reports/:id/narrative/decision", writeLimiterMiddleware, ...canRead, (c) => IepReportNarrativeController.decide(c));
iepRouter.post(
  "/reports/:id/publish",
  writeLimiterMiddleware,
  ...canWrite,
  (c) => IepController.publishReport(c),
);
iepRouter.post("/reports/:id/notices/resend", writeLimiterMiddleware, ...canWrite, (c) =>
  IepController.resendNotices(c),
);
iepRouter.put("/reports/:id/delivery", writeLimiterMiddleware, ...canWrite, (c) =>
  IepController.setReportDelivery(c),
);
iepRouter.get("/reports/:id/guardian-preview", readLimiterMiddleware, ...canRead, (c) =>
  IepController.guardianPreview(c),
);
iepRouter.get("/reports/:id/guardian-preview/pdf", readLimiterMiddleware, ...canRead, (c) =>
  IepController.guardianPreviewPdf(c),
);
iepRouter.get("/reports/:id/publications", readLimiterMiddleware, ...canRead, (c) =>
  IepController.reportPublications(c),
);

// The IEP of a semester and the lists it chooses from.
iepRouter.get("/students/:id/programs", readLimiterMiddleware, ...canRead, (c) => IepProgramController.list(c));
iepRouter.post("/students/:id/programs", writeLimiterMiddleware, ...canWrite, (c) => IepProgramController.create(c));
iepRouter.get("/programs/:id", readLimiterMiddleware, ...canRead, (c) => IepProgramController.get(c));
iepRouter.get("/programs/:id/pdf", readLimiterMiddleware, ...canRead, (c) => IepProgramController.pdf(c));
iepRouter.put("/programs/:id/sections/:section", writeLimiterMiddleware, ...canEditProgram, (c) => IepProgramController.saveSection(c));
iepRouter.post("/programs/:id/commands", writeLimiterMiddleware, ...canEditProgram, (c) => IepProgramController.command(c));
iepRouter.post("/programs/:id/notes", writeLimiterMiddleware, ...canReview, (c) => IepProgramController.addNote(c));
iepRouter.put("/program-notes/:id", writeLimiterMiddleware, ...canReview, (c) => IepProgramController.editNote(c));
iepRouter.put("/program-notes/:id/resolve", writeLimiterMiddleware, ...canWrite, (c) => IepProgramController.resolveNote(c));
iepRouter.put("/program-notes/:id/ask", writeLimiterMiddleware, ...canWrite, (c) => IepProgramController.askNote(c));
iepRouter.put("/program-notes/:id/close", writeLimiterMiddleware, ...canReview, (c) => IepProgramController.closeNote(c));
iepRouter.delete("/program-notes/:id", writeLimiterMiddleware, ...canReview, (c) => IepProgramController.withdrawNote(c));
iepRouter.get("/narrative-templates", readLimiterMiddleware, ...canWrite, (c) => IepNarrativeController.list(c));
iepRouter.put("/narrative-templates/:score", writeLimiterMiddleware, ...canWrite, (c) => IepNarrativeController.save(c));
iepRouter.delete("/narrative-templates/:score", writeLimiterMiddleware, ...canWrite, (c) => IepNarrativeController.clear(c));
iepRouter.get("/catalog", readLimiterMiddleware, ...canRead, (c) => IepProgramController.catalog(c));
iepRouter.post("/catalog", writeLimiterMiddleware, ...canManage, (c) => IepProgramController.createCatalogItem(c));
iepRouter.put("/catalog/:id", writeLimiterMiddleware, ...canManage, (c) => IepProgramController.updateCatalogItem(c));
iepRouter.put("/catalog/:id/active", writeLimiterMiddleware, ...canManage, (c) => IepProgramController.setCatalogItemActive(c));
