import type { Context } from "hono";
import { AttendanceCorrectionService } from "../service/attendance-correction-service";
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

  static async requestCorrection(c: Context<{ Variables: AuthVariables }>) {
    const params = Validation.validate(ClassValidation.CLASS_PARAMS, c.req.param());
    const body = Validation.validate(AttendanceValidation.CORRECTION_REQUEST, await c.req.json().catch(() => null));
    return c.json({ data: await AttendanceCorrectionService.request(params.id, body, c.get("principal")) }, 201);
  }

  static async listCorrections(c: Context<{ Variables: AuthVariables }>) {
    const query = Validation.validate(AttendanceValidation.CORRECTION_LIST_QUERY, c.req.query());
    return c.json({ data: await AttendanceCorrectionService.list(query, c.get("principal")) });
  }

  static async correctionCounts(c: Context<{ Variables: AuthVariables }>) {
    return c.json({ data: await AttendanceCorrectionService.counts(c.get("principal")) });
  }

  static async markCorrectionsSeen(c: Context<{ Variables: AuthVariables }>) {
    return c.json({ data: await AttendanceCorrectionService.markSeen(c.get("principal")) });
  }

  static async cancelCorrection(c: Context<{ Variables: AuthVariables }>) {
    const params = Validation.validate(AttendanceValidation.CORRECTION_PARAMS, c.req.param());
    return c.json({ data: await AttendanceCorrectionService.cancel(params.id, c.get("principal")) });
  }

  static async approveCorrection(c: Context<{ Variables: AuthVariables }>) {
    const params = Validation.validate(AttendanceValidation.CORRECTION_PARAMS, c.req.param());
    const body = Validation.validate(AttendanceValidation.CORRECTION_APPROVE, await c.req.json().catch(() => ({})));
    return c.json({ data: await AttendanceCorrectionService.approve(params.id, body.note, c.get("principal")) });
  }

  static async rejectCorrection(c: Context<{ Variables: AuthVariables }>) {
    const params = Validation.validate(AttendanceValidation.CORRECTION_PARAMS, c.req.param());
    const body = Validation.validate(AttendanceValidation.CORRECTION_REJECT, await c.req.json().catch(() => null));
    return c.json({ data: await AttendanceCorrectionService.reject(params.id, body.note, c.get("principal")) });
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
