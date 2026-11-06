import { Hono } from "hono";
import { ObservationController } from "../controller/observation-controller";
import { authMiddleware } from "../middleware/auth-middleware";
import { requireAnyPermission, requirePermission } from "../middleware/permission-middleware";
import { readLimiterMiddleware, writeLimiterMiddleware } from "../middleware/rate-limiter";
import { Permission } from "../permissions";
import type { AuthVariables } from "../type/hono-context";

export const observationRouter = new Hono<{ Variables: AuthVariables }>();

const canManage = [authMiddleware, requirePermission(Permission.USE, Permission.OBSERVATION_MANAGE)] as const;
const canRecord = [authMiddleware, requirePermission(Permission.USE, Permission.OBSERVATION_RECORD)] as const;
const canRead = [authMiddleware, requirePermission(Permission.USE, Permission.OBSERVATION_READ)] as const;
// A teacher who only fills in what is assigned has no read permission, but sees their own assignments.
const canSee = [authMiddleware, requirePermission(Permission.USE), requireAnyPermission(Permission.OBSERVATION_READ, Permission.OBSERVATION_RECORD)] as const;

// The coordinator's overview of the unit. Only those who assign and cancel observations need it.
observationRouter.get("/observation-summary", readLimiterMiddleware, ...canManage, (c) => ObservationController.summary(c));
observationRouter.get("/audit-summary", readLimiterMiddleware, authMiddleware, requirePermission(Permission.USE, Permission.AUDIT_READ), (c) => ObservationController.auditSummary(c));

observationRouter.get("/observation-definitions", readLimiterMiddleware, ...canSee, (c) => ObservationController.listDefinitions(c));
observationRouter.post("/observation-definitions", writeLimiterMiddleware, ...canManage, (c) => ObservationController.createDefinition(c));
observationRouter.put("/observation-definitions/:id", writeLimiterMiddleware, ...canManage, (c) => ObservationController.updateDefinition(c));
observationRouter.post("/observation-definitions/:id/publish", writeLimiterMiddleware, ...canManage, (c) => ObservationController.publishDefinition(c));

observationRouter.post("/observation-assignments", writeLimiterMiddleware, ...canManage, (c) => ObservationController.assign(c));
observationRouter.get("/observation-assignments", readLimiterMiddleware, ...canSee, (c) => ObservationController.list(c));
observationRouter.get("/observation-assignments/:id", readLimiterMiddleware, ...canSee, (c) => ObservationController.get(c));
observationRouter.post("/observation-assignments/:id/cancel", writeLimiterMiddleware, ...canManage, (c) => ObservationController.cancel(c));
observationRouter.put("/observation-assignments/:id/fedc", writeLimiterMiddleware, ...canRecord, (c) => ObservationController.saveDraft(c));
observationRouter.post("/observation-assignments/:id/fedc/complete", writeLimiterMiddleware, ...canRecord, (c) => ObservationController.complete(c));

// The audit permission is separate from the observation ones, so an auditor needs no right to read answers.
observationRouter.get("/observation-audit", readLimiterMiddleware, authMiddleware, requirePermission(Permission.USE, Permission.AUDIT_READ), (c) => ObservationController.audit(c));
observationRouter.get("/students/:id/support-teachers", readLimiterMiddleware, ...canManage, (c) => ObservationController.supportTeachers(c));
observationRouter.get("/students/:id/fedc-observations", readLimiterMiddleware, ...canRead, (c) => ObservationController.history(c));
