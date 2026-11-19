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

mtssRouter.get("/students", readLimiterMiddleware, ...canRead, (c) => MtssController.students(c));
mtssRouter.get("/classes", readLimiterMiddleware, ...canRead, (c) => MtssController.classes(c));
mtssRouter.get("/classes/:id", readLimiterMiddleware, ...canRead, (c) => MtssController.classDetail(c));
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
