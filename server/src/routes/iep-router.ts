import { Hono } from "hono";
import { IepController } from "../controller/iep-controller";
import { authMiddleware } from "../middleware/auth-middleware";
import {
  requireAnyPermission,
  requirePermission,
} from "../middleware/permission-middleware";
import {
  readLimiterMiddleware,
  writeLimiterMiddleware,
} from "../middleware/rate-limiter";
import { IepReviewStage } from "../constants/iep";
import { Permission } from "../permissions";
import type { AuthVariables } from "../type/hono-context";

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
const canApprove = [
  authMiddleware,
  requirePermission(Permission.USE, Permission.IEP_APPROVE),
] as const;
const canReview = [
  authMiddleware,
  requirePermission(Permission.USE),
  requireAnyPermission(Permission.IEP_MANAGE, Permission.IEP_APPROVE),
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
iepRouter.post("/students/:id/plans", writeLimiterMiddleware, ...canWrite, (c) =>
  IepController.createPlan(c),
);
iepRouter.get("/plans/:id", readLimiterMiddleware, ...canRead, (c) =>
  IepController.getPlan(c),
);
iepRouter.post(
  "/plans/:id/goals",
  writeLimiterMiddleware,
  ...canWrite,
  (c) => IepController.addGoal(c),
);
iepRouter.get("/queue-counts", readLimiterMiddleware, ...canReview, (c) =>
  IepController.queueCounts(c),
);
iepRouter.post("/plans/:id/notes", writeLimiterMiddleware, ...canManage, (c) =>
  IepController.addNote(c),
);
iepRouter.put("/notes/:id/resolve", writeLimiterMiddleware, ...canWrite, (c) =>
  IepController.resolveNote(c),
);
iepRouter.delete("/notes/:id", writeLimiterMiddleware, ...canManage, (c) =>
  IepController.withdrawNote(c),
);
iepRouter.delete("/plans/:id", writeLimiterMiddleware, ...canWrite, (c) =>
  IepController.deletePlan(c),
);
iepRouter.put(
  "/plans/:id/readiness",
  writeLimiterMiddleware,
  ...canManage,
  (c) => IepController.setReadiness(c),
);
iepRouter.post(
  "/goals/:id/versions",
  writeLimiterMiddleware,
  ...canWrite,
  (c) => IepController.reviseGoal(c),
);
iepRouter.delete("/goals/:id", writeLimiterMiddleware, ...canWrite, (c) =>
  IepController.deleteGoal(c),
);
iepRouter.post("/goals/:id/reopen", writeLimiterMiddleware, ...canManage, (c) =>
  IepController.reopenGoal(c),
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

// Reports: the queue first, so "report-queue" is never read as an id.
iepRouter.get("/report-queue", readLimiterMiddleware, ...canReview, (c) =>
  IepController.reportQueue(c),
);
iepRouter.get("/plans/:id/progress", readLimiterMiddleware, ...canRead, (c) =>
  IepController.progress(c),
);
iepRouter.get("/plans/:id/coverage", readLimiterMiddleware, ...canRead, (c) =>
  IepController.reportCoverage(c),
);
iepRouter.post("/plans/:id/incomplete-allowance", writeLimiterMiddleware, ...canManage, (c) =>
  IepController.allowIncomplete(c),
);
iepRouter.delete("/plans/:id/incomplete-allowance", writeLimiterMiddleware, ...canManage, (c) =>
  IepController.revokeIncomplete(c),
);
iepRouter.post(
  "/students/:id/summary-reports",
  writeLimiterMiddleware,
  ...canWrite,
  (c) => IepController.generateSummary(c),
);
iepRouter.get("/students/:id/reports", readLimiterMiddleware, ...canRead, (c) =>
  IepController.reports(c),
);
iepRouter.post(
  "/plans/:id/report",
  writeLimiterMiddleware,
  ...canWrite,
  (c) => IepController.generateReport(c),
);
iepRouter.delete("/reports/:id", writeLimiterMiddleware, ...canWrite, (c) =>
  IepController.deleteReport(c),
);
iepRouter.get("/reports/:id", readLimiterMiddleware, ...canRead, (c) =>
  IepController.report(c),
);
iepRouter.post(
  "/reports/:id/submit",
  writeLimiterMiddleware,
  ...canWrite,
  (c) => IepController.submitReport(c),
);
iepRouter.post(
  "/reports/:id/coordinator-decision",
  writeLimiterMiddleware,
  ...canManage,
  (c) => IepController.decideReport(c, IepReviewStage.COORDINATOR),
);
iepRouter.post(
  "/reports/:id/director-decision",
  writeLimiterMiddleware,
  ...canApprove,
  (c) => IepController.decideReport(c, IepReviewStage.DIRECTOR),
);
iepRouter.post(
  "/reports/:id/publish",
  writeLimiterMiddleware,
  ...canManage,
  (c) => IepController.publishReport(c),
);
iepRouter.get("/reports/:id/publications", readLimiterMiddleware, ...canRead, (c) =>
  IepController.reportPublications(c),
);
