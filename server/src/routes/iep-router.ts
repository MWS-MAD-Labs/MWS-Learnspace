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
import { Permission } from "../permissions";
import type { AuthVariables } from "../type/hono-context";

export const iepRouter = new Hono<{ Variables: AuthVariables }>();

const canRead = [
  authMiddleware,
  requirePermission(Permission.USE, Permission.IEP_READ),
] as const;
// Writing a goal takes write (for the students a teacher supports) or manage (for the unit); the service checks which students.
const canWrite = [
  authMiddleware,
  requirePermission(Permission.USE),
  requireAnyPermission(Permission.IEP_WRITE, Permission.IEP_MANAGE),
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
iepRouter.post(
  "/students/:id/goals",
  writeLimiterMiddleware,
  ...canWrite,
  (c) => IepController.addGoal(c),
);
iepRouter.put(
  "/students/:id/readiness",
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
iepRouter.post("/goals/:id/reopen", writeLimiterMiddleware, ...canManage, (c) =>
  IepController.reopenGoal(c),
);

iepRouter.get("/students/:id/evidence/weeks", readLimiterMiddleware, ...canRead, (c) =>
  IepController.evidenceWeeks(c),
);
iepRouter.get("/students/:id/evidence", readLimiterMiddleware, ...canRead, (c) =>
  IepController.evidence(c),
);
iepRouter.put(
  "/students/:id/evidence",
  writeLimiterMiddleware,
  ...canWrite,
  (c) => IepController.saveEvidence(c),
);
iepRouter.post(
  "/students/:id/evidence/submit",
  writeLimiterMiddleware,
  ...canWrite,
  (c) => IepController.submitEvidence(c),
);
iepRouter.post(
  "/students/:id/evidence/reopen",
  writeLimiterMiddleware,
  ...canManage,
  (c) => IepController.reopenEvidence(c),
);
