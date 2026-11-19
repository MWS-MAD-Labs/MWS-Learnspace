import { Hono } from "hono";
import { MtssController } from "../controller/mtss-controller";
import { authMiddleware } from "../middleware/auth-middleware";
import { requireAnyPermission, requirePermission } from "../middleware/permission-middleware";
import { readLimiterMiddleware, writeLimiterMiddleware } from "../middleware/rate-limiter";
import { Permission } from "../permissions";
import type { AuthVariables } from "../type/hono-context";

export const mtssRouter = new Hono<{ Variables: AuthVariables }>();

const canRead = [authMiddleware, requirePermission(Permission.USE, Permission.MTSS_READ)] as const;
// Opening and editing a case is for a teacher who writes or a manager; the service checks which students.
const canWrite = [authMiddleware, requirePermission(Permission.USE), requireAnyPermission(Permission.MTSS_WRITE, Permission.MTSS_MANAGE)] as const;
const canManage = [authMiddleware, requirePermission(Permission.USE, Permission.MTSS_MANAGE)] as const;

mtssRouter.get("/strategies", readLimiterMiddleware, ...canRead, (c) => MtssController.strategies(c));
mtssRouter.get("/strategies/:id", readLimiterMiddleware, ...canRead, (c) => MtssController.strategy(c));
mtssRouter.post("/strategies", writeLimiterMiddleware, ...canManage, (c) => MtssController.createStrategy(c));
mtssRouter.put("/strategies/:id", writeLimiterMiddleware, ...canManage, (c) => MtssController.updateStrategy(c));
mtssRouter.put("/strategies/:id/active", writeLimiterMiddleware, ...canManage, (c) => MtssController.setStrategyActive(c));

mtssRouter.get("/focus-areas", readLimiterMiddleware, ...canRead, (c) => MtssController.focusAreas(c));
mtssRouter.get("/focus-areas/options", readLimiterMiddleware, ...canManage, (c) => MtssController.focusAreaOptions(c));
mtssRouter.get("/focus-areas/allowed", readLimiterMiddleware, ...canRead, (c) => MtssController.allowedFocusAreas(c));
mtssRouter.get("/focus-areas/:id", readLimiterMiddleware, ...canRead, (c) => MtssController.focusArea(c));
mtssRouter.post("/focus-areas", writeLimiterMiddleware, ...canManage, (c) => MtssController.createFocusArea(c));
mtssRouter.put("/focus-areas/:id", writeLimiterMiddleware, ...canManage, (c) => MtssController.updateFocusArea(c));
mtssRouter.put("/focus-areas/:id/active", writeLimiterMiddleware, ...canManage, (c) => MtssController.setFocusAreaActive(c));

mtssRouter.get("/goal-templates", readLimiterMiddleware, ...canRead, (c) => MtssController.goalTemplates(c));
mtssRouter.get("/goal-templates/:id", readLimiterMiddleware, ...canRead, (c) => MtssController.goalTemplate(c));
mtssRouter.post("/goal-templates", writeLimiterMiddleware, ...canManage, (c) => MtssController.createGoalTemplate(c));
mtssRouter.put("/goal-templates/:id", writeLimiterMiddleware, ...canManage, (c) => MtssController.updateGoalTemplate(c));
mtssRouter.put("/goal-templates/:id/active", writeLimiterMiddleware, ...canManage, (c) => MtssController.setGoalTemplateActive(c));

mtssRouter.get("/interventions/options", readLimiterMiddleware, ...canRead, (c) => MtssController.interventionOptions(c));
mtssRouter.get("/interventions", readLimiterMiddleware, ...canRead, (c) => MtssController.interventions(c));
mtssRouter.post("/interventions", writeLimiterMiddleware, ...canWrite, (c) => MtssController.startIntervention(c));
mtssRouter.get("/interventions/:id", readLimiterMiddleware, ...canRead, (c) => MtssController.intervention(c));
mtssRouter.put("/interventions/:id", writeLimiterMiddleware, ...canWrite, (c) => MtssController.updateIntervention(c));
mtssRouter.put("/interventions/:id/pause", writeLimiterMiddleware, ...canWrite, (c) => MtssController.pauseIntervention(c));
mtssRouter.put("/interventions/:id/resume", writeLimiterMiddleware, ...canWrite, (c) => MtssController.resumeIntervention(c));
mtssRouter.post("/interventions/:id/end", writeLimiterMiddleware, ...canWrite, (c) => MtssController.endIntervention(c));
mtssRouter.put("/interventions/:id/owner", writeLimiterMiddleware, ...canManage, (c) => MtssController.setInterventionOwner(c));
mtssRouter.get("/interventions/:id/check-ins", readLimiterMiddleware, ...canRead, (c) => MtssController.checkIns(c));
mtssRouter.post("/interventions/:id/check-ins", writeLimiterMiddleware, ...canWrite, (c) => MtssController.addCheckIn(c));
mtssRouter.put("/check-ins/:id", writeLimiterMiddleware, ...canWrite, (c) => MtssController.updateCheckIn(c));

mtssRouter.get("/students", readLimiterMiddleware, ...canRead, (c) => MtssController.students(c));
mtssRouter.get("/people", readLimiterMiddleware, ...canRead, (c) => MtssController.people(c));
mtssRouter.get("/cases", readLimiterMiddleware, ...canRead, (c) => MtssController.cases(c));
mtssRouter.get("/cases/:id", readLimiterMiddleware, ...canRead, (c) => MtssController.getCase(c));
mtssRouter.post("/cases", writeLimiterMiddleware, ...canWrite, (c) => MtssController.openCase(c));
mtssRouter.put("/cases/:id", writeLimiterMiddleware, ...canWrite, (c) => MtssController.updateCase(c));
mtssRouter.put("/cases/:id/lead", writeLimiterMiddleware, ...canManage, (c) => MtssController.setLead(c));
mtssRouter.get("/cases/:id/decisions", readLimiterMiddleware, ...canRead, (c) => MtssController.decisions(c));
mtssRouter.post("/cases/:id/decisions", writeLimiterMiddleware, ...canWrite, (c) => MtssController.propose(c));
mtssRouter.get("/decisions", readLimiterMiddleware, ...canManage, (c) => MtssController.decisionQueue(c));
mtssRouter.put("/decisions/:id/approve", writeLimiterMiddleware, ...canManage, (c) => MtssController.approve(c));
mtssRouter.put("/decisions/:id/reject", writeLimiterMiddleware, ...canManage, (c) => MtssController.reject(c));
mtssRouter.put("/decisions/:id/withdraw", writeLimiterMiddleware, ...canWrite, (c) => MtssController.withdraw(c));
mtssRouter.put("/cases/:id/team", writeLimiterMiddleware, ...canWrite, (c) => MtssController.setTeam(c));
