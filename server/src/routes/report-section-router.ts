import { Hono } from "hono";
import { ReportSectionController } from "../controller/report-section-controller";
import { authMiddleware } from "../middleware/auth-middleware";
import { requirePermission } from "../middleware/permission-middleware";
import { writeLimiterMiddleware } from "../middleware/rate-limiter";
import { Permission } from "../permissions";
import type { AuthVariables } from "../type/hono-context";

export const reportSectionRouter = new Hono<{ Variables: AuthVariables }>();

const canManage = [writeLimiterMiddleware, authMiddleware, requirePermission(Permission.REPORT_MANAGE)] as const;

reportSectionRouter.put("/:id", ...canManage, (c) => ReportSectionController.update(c));
reportSectionRouter.delete("/:id", ...canManage, (c) => ReportSectionController.remove(c));
