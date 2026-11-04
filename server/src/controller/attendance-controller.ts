import type { Context } from "hono";
import { AttendanceAuditService } from "../service/attendance-audit-service";
import { AttendanceOverviewService } from "../service/attendance-overview-service";
import { AttendanceRecapService } from "../service/attendance-recap-service";
import { AttendanceService } from "../service/attendance-service";
import type { AuthVariables } from "../type/hono-context";
import { AttendanceValidation } from "../validation/attendance-validation";
import { ClassValidation } from "../validation/class-validation";
import { Validation } from "../validation/validation";

export class AttendanceController {
  static async getDay(c: Context<{ Variables: AuthVariables }>) {
    const params = Validation.validate(ClassValidation.CLASS_PARAMS, c.req.param());
    const query = Validation.validate(AttendanceValidation.QUERY, c.req.query());
    return c.json({ data: await AttendanceService.getDay(params.id, query.date, c.get("principal")) });
  }

  static async save(c: Context<{ Variables: AuthVariables }>) {
    const params = Validation.validate(ClassValidation.CLASS_PARAMS, c.req.param());
    const body = Validation.validate(AttendanceValidation.SAVE, await c.req.json().catch(() => null));
    return c.json({ data: await AttendanceService.save(params.id, body, c.get("principal")) });
  }

  static async history(c: Context<{ Variables: AuthVariables }>) {
    const params = Validation.validate(ClassValidation.CLASS_PARAMS, c.req.param());
    const query = Validation.validate(AttendanceValidation.HISTORY_QUERY, c.req.query());
    return c.json({ data: await AttendanceService.history(params.id, query, c.get("principal")) });
  }

  static async recap(c: Context<{ Variables: AuthVariables }>) {
    const params = Validation.validate(ClassValidation.CLASS_PARAMS, c.req.param());
    const query = Validation.validate(AttendanceValidation.RECAP_QUERY, c.req.query());
    return c.json({ data: await AttendanceRecapService.recap(params.id, query, c.get("principal")) });
  }

  static async overview(c: Context<{ Variables: AuthVariables }>) {
    const query = Validation.validate(AttendanceValidation.OVERVIEW_QUERY, c.req.query());
    return c.json({ data: await AttendanceOverviewService.overview(query, c.get("principal")) });
  }

  static async audit(c: Context<{ Variables: AuthVariables }>) {
    const query = Validation.validate(AttendanceValidation.AUDIT_QUERY, c.req.query());
    return c.json({ data: await AttendanceAuditService.list(query, c.get("principal")) });
  }
}
