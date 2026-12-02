import type { Context } from "hono";
import type { PeriodKind } from "../constants/class-report";
import { ClassReportErrorMessage } from "../constants/class-report";
import { ResponseError } from "../error/response-error";
import { PcMentorPeriod } from "../constants/pc-mentor";
import { PcMentorService } from "../service/pc-mentor-service";
import type { AuthVariables } from "../type/hono-context";
import { ClassReportValidation } from "../validation/class-report-validation";
import { MidSemesterReportValidation } from "../validation/mid-semester-report-validation";
import { PcMentorValidation } from "../validation/pc-mentor-validation";
import { Validation } from "../validation/validation";

type Ctx = Context<{ Variables: AuthVariables }>;

const kindOf = (period: PcMentorPeriod): PeriodKind => (period === PcMentorPeriod.MID_SEMESTER ? "MID_SEMESTER" : "SEMESTER");
const body = async (c: Ctx) => c.req.json().catch(() => null);

export class PcMentorController {
  static async students(c: Ctx) {
    return c.json({ data: await PcMentorService.students(c.get("principal")) });
  }

  static async monthly(c: Ctx) {
    const p = Validation.validate(PcMentorValidation.MONTHLY_PARAMS, c.req.param());
    return c.json({ data: await PcMentorService.monthly(p.student_id, p.month, c.get("principal")) });
  }

  static async saveMonthly(c: Ctx) {
    const p = Validation.validate(PcMentorValidation.MONTHLY_SUBJECT_PARAMS, c.req.param());
    const request = Validation.validate(ClassReportValidation.SAVE_STUDENT_SUBJECT, await body(c));
    return c.json({ data: await PcMentorService.saveMonthly(p.student_id, p.month, p.subject_id, request, c.get("principal")) });
  }

  static async period(c: Ctx) {
    const p = Validation.validate(PcMentorValidation.PERIOD_PARAMS, c.req.param());
    return c.json({ data: await PcMentorService.period(kindOf(p.period), p.semester_id, p.student_id, c.get("principal")) });
  }

  static async savePeriod(c: Ctx) {
    const p = Validation.validate(PcMentorValidation.PERIOD_ACTIVITY_PARAMS, c.req.param());
    const request = Validation.validate(MidSemesterReportValidation.SAVE_STUDENT, await body(c));
    return c.json({ data: await PcMentorService.savePeriod(kindOf(p.period), p.semester_id, p.student_id, p.subject_id, request, c.get("principal")) });
  }

  static async addPhoto(c: Ctx) {
    const p = Validation.validate(PcMentorValidation.PERIOD_ACTIVITY_PARAMS, c.req.param());
    const form = await c.req.parseBody().catch(() => ({}) as Record<string, string | File>);
    // Nothing but the file is asked for: any other field is refused.
    const { file, ...fields } = form;
    Validation.validate(ClassReportValidation.PHOTO_FORM, fields);
    if (!(file instanceof File)) throw new ResponseError(400, ClassReportErrorMessage.PHOTO_NO_FILE);
    return c.json({ data: await PcMentorService.addPhoto(kindOf(p.period), p.semester_id, p.student_id, p.subject_id, file, c.get("principal")) }, 201);
  }

  static async removePhoto(c: Ctx) {
    const p = Validation.validate(PcMentorValidation.PERIOD_PHOTO_PARAMS, c.req.param());
    return c.json({ data: await PcMentorService.removePhoto(kindOf(p.period), p.semester_id, p.student_id, p.subject_id, p.photo_id, c.get("principal")) });
  }

  static async photo(c: Ctx) {
    const p = Validation.validate(PcMentorValidation.PERIOD_PHOTO_PARAMS, c.req.param());
    const file = await PcMentorService.readPhoto(kindOf(p.period), p.semester_id, p.student_id, p.subject_id, p.photo_id, c.get("principal"));
    return c.body(file.bytes as unknown as ArrayBuffer, 200, { "Content-Type": file.contentType, "Content-Disposition": "inline", "X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store" });
  }
}
