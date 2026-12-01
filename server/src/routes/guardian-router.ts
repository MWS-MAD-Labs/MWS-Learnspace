import { Hono } from "hono";
import { PERIOD_KIND, PERIOD_KINDS } from "../constants/class-report";
import { GuardianClassReportController } from "../controller/guardian-class-report-controller";
import { GuardianReportController } from "../controller/guardian-report-controller";
import { guardianAuthMiddleware } from "../middleware/guardian-auth-middleware";
import { readLimiterMiddleware, writeLimiterMiddleware } from "../middleware/rate-limiter";
import type { GuardianVariables } from "../type/guardian-context";

// What a signed-in guardian can see: the published reports of their own children.
export const guardianRouter = new Hono<{ Variables: GuardianVariables }>();

guardianRouter.use("*", guardianAuthMiddleware);

guardianRouter.get("/reports", readLimiterMiddleware, (c) => GuardianReportController.list(c));
guardianRouter.get("/reports/:id", readLimiterMiddleware, (c) => GuardianReportController.get(c));
guardianRouter.get("/reports/:id/pdf", readLimiterMiddleware, (c) => GuardianReportController.pdf(c));
guardianRouter.get("/reports/:id/photos/:photo_id", readLimiterMiddleware, (c) => GuardianReportController.photo(c));
guardianRouter.post("/reports/:id/acknowledge", writeLimiterMiddleware, (c) => GuardianReportController.acknowledge(c));

// The monthly report of the class of a child, in its own copy.
guardianRouter.get("/monthly-reports", readLimiterMiddleware, (c) => GuardianClassReportController.list(c));
guardianRouter.get("/monthly-reports/:id", readLimiterMiddleware, (c) => GuardianClassReportController.get(c));
guardianRouter.get("/monthly-reports/:id/pdf", readLimiterMiddleware, (c) => GuardianClassReportController.pdf(c));
guardianRouter.get("/monthly-reports/:id/photos/:photo_id", readLimiterMiddleware, (c) => GuardianClassReportController.photo(c));
guardianRouter.post("/monthly-reports/:id/acknowledge", writeLimiterMiddleware, (c) => GuardianClassReportController.acknowledge(c));

// The Mid Semester report and the Semester report of the class of a child, each in its own copy.
for (const periodKind of PERIOD_KINDS) {
  const base = `/${PERIOD_KIND[periodKind].segment}`;
  guardianRouter.get(`${base}`, readLimiterMiddleware, (c) => GuardianClassReportController.listMid(c));
  guardianRouter.get(`${base}/:id`, readLimiterMiddleware, (c) => GuardianClassReportController.getMid(c));
  guardianRouter.get(`${base}/:id/pdf`, readLimiterMiddleware, (c) => GuardianClassReportController.pdfMid(c));
  guardianRouter.get(`${base}/:id/photos/:photo_id`, readLimiterMiddleware, (c) => GuardianClassReportController.photoMid(c));
  guardianRouter.post(`${base}/:id/acknowledge`, writeLimiterMiddleware, (c) => GuardianClassReportController.acknowledgeMid(c));
}
