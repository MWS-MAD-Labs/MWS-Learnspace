import type { Context } from "hono";
import { ClassReportErrorMessage, ClassReportStage } from "../constants/class-report";
import { ResponseError } from "../error/response-error";
import { MidSemesterPhotoService } from "../service/mid-semester-photo-service";
import { MidSemesterReportService } from "../service/mid-semester-report-service";
import { MidSemesterSheetService } from "../service/mid-semester-sheet-service";
import { MidSemesterReviewService } from "../service/mid-semester-review-service";
import type { AuthVariables } from "../type/hono-context";
import { ClassReportValidation } from "../validation/class-report-validation";
import { MidHealthValidation, MidSemesterReportValidation } from "../validation/mid-semester-report-validation";
import { Validation } from "../validation/validation";

type Ctx = Context<{ Variables: AuthVariables }>;

const body = async (c: Ctx) => c.req.json().catch(() => ({}));

export class MidSemesterReportController {
  static async get(c: Ctx) {
    const p = Validation.validate(MidSemesterReportValidation.PARAMS, c.req.param());
    return c.json({ data: await MidSemesterReportService.get(p.id, p.semester_id, c.get("principal")) });
  }

  static async saveFocus(c: Ctx) {
    const p = Validation.validate(MidSemesterReportValidation.ACTIVITY_PARAMS, c.req.param());
    const request = Validation.validate(MidSemesterReportValidation.SAVE_FOCUS, await body(c));
    return c.json({ data: await MidSemesterReportService.saveFocus(p.id, p.semester_id, p.subject_id, request, c.get("principal")) });
  }

  static async overview(c: Ctx) {
    const p = Validation.validate(MidSemesterReportValidation.PARAMS, c.req.param());
    return c.json({ data: await MidSemesterReportService.overview(p.id, p.semester_id, c.get("principal")) });
  }

  static async student(c: Ctx) {
    const p = Validation.validate(MidSemesterReportValidation.STUDENT_PARAMS, c.req.param());
    return c.json({ data: await MidSemesterReportService.student(p.id, p.semester_id, p.student_id, c.get("principal")) });
  }

  static async sheet(c: Ctx) {
    const p = Validation.validate(MidSemesterReportValidation.STUDENT_PARAMS, c.req.param());
    return c.json({ data: await MidSemesterSheetService.forStudent(p.id, p.semester_id, p.student_id, c.get("principal")) });
  }

  static async sheetPdf(c: Ctx) {
    const p = Validation.validate(MidSemesterReportValidation.STUDENT_PARAMS, c.req.param());
    const file = await MidSemesterSheetService.pdf(p.id, p.semester_id, p.student_id, c.get("principal"));
    return c.body(file.bytes as unknown as ArrayBuffer, 200, file.headers);
  }

  static async saveHealth(c: Ctx) {
    const p = Validation.validate(MidSemesterReportValidation.STUDENT_PARAMS, c.req.param());
    const request = Validation.validate(MidHealthValidation.SAVE, await body(c));
    return c.json({ data: await MidSemesterReportService.saveHealth(p.id, p.semester_id, p.student_id, request, c.get("principal")) });
  }

  static async uploadMain(c: Ctx) {
    const p = Validation.validate(MidSemesterReportValidation.STUDENT_PARAMS, c.req.param());
    const form = await c.req.parseBody().catch(() => ({}) as Record<string, string | File>);
    const { file, ...fields } = form;
    Validation.validate(ClassReportValidation.PHOTO_FORM, fields);
    if (!(file instanceof File)) throw new ResponseError(400, ClassReportErrorMessage.PHOTO_NO_FILE);
    await MidSemesterPhotoService.uploadMain(p.id, p.semester_id, p.student_id, file, c.get("principal"));
    return c.json({ data: await MidSemesterReportService.student(p.id, p.semester_id, p.student_id, c.get("principal")) }, 201);
  }

  static async removeMain(c: Ctx) {
    const p = Validation.validate(MidSemesterReportValidation.STUDENT_PARAMS, c.req.param());
    await MidSemesterPhotoService.removeMain(p.id, p.semester_id, p.student_id, c.get("principal"));
    return c.json({ data: await MidSemesterReportService.student(p.id, p.semester_id, p.student_id, c.get("principal")) });
  }

  static async mainPhoto(c: Ctx) {
    const p = Validation.validate(MidSemesterReportValidation.STUDENT_PARAMS, c.req.param());
    const file = await MidSemesterPhotoService.downloadMain(p.id, p.semester_id, p.student_id, c.get("principal"));
    return c.body(file.bytes as unknown as ArrayBuffer, 200, { "Content-Type": file.contentType, "Content-Disposition": "inline", "X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store" });
  }

  static async saveStudent(c: Ctx) {
    const p = Validation.validate(MidSemesterReportValidation.STUDENT_ACTIVITY_PARAMS, c.req.param());
    const request = Validation.validate(MidSemesterReportValidation.SAVE_STUDENT, await body(c));
    return c.json({ data: await MidSemesterReportService.saveStudent(p.id, p.semester_id, p.student_id, p.subject_id, request, c.get("principal")) });
  }

  static async uploadPhoto(c: Ctx) {
    const p = Validation.validate(MidSemesterReportValidation.STUDENT_ACTIVITY_PARAMS, c.req.param());
    const form = await c.req.parseBody().catch(() => ({}) as Record<string, string | File>);
    // Nothing but the file is asked for: any other field is refused.
    const { file, ...fields } = form;
    Validation.validate(ClassReportValidation.PHOTO_FORM, fields);
    if (!(file instanceof File)) throw new ResponseError(400, ClassReportErrorMessage.PHOTO_NO_FILE);
    await MidSemesterPhotoService.upload(p.id, p.semester_id, p.student_id, p.subject_id, file, c.get("principal"));
    return c.json({ data: await MidSemesterReportService.student(p.id, p.semester_id, p.student_id, c.get("principal")) }, 201);
  }

  static async removePhoto(c: Ctx) {
    const p = Validation.validate(MidSemesterReportValidation.PHOTO_PARAMS, c.req.param());
    await MidSemesterPhotoService.remove(p.id, p.semester_id, p.student_id, p.subject_id, p.photo_id, c.get("principal"));
    return c.json({ data: await MidSemesterReportService.student(p.id, p.semester_id, p.student_id, c.get("principal")) });
  }

  static async photo(c: Ctx) {
    const p = Validation.validate(MidSemesterReportValidation.PHOTO_PARAMS, c.req.param());
    const file = await MidSemesterPhotoService.download(p.id, p.semester_id, p.student_id, p.subject_id, p.photo_id, c.get("principal"));
    return c.body(file.bytes as unknown as ArrayBuffer, 200, { "Content-Type": file.contentType, "Content-Disposition": "inline", "X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store" });
  }

  static async submit(c: Ctx) {
    const p = Validation.validate(MidSemesterReportValidation.PARAMS, c.req.param());
    const request = Validation.validate(ClassReportValidation.SUBMIT, await body(c));
    await MidSemesterReviewService.submit(p.id, p.semester_id, request, c.get("principal"));
    return c.json({ data: await MidSemesterReportService.get(p.id, p.semester_id, c.get("principal")) });
  }

  static decide(stage: ClassReportStage) {
    return async (c: Ctx) => {
      const p = Validation.validate(MidSemesterReportValidation.PARAMS, c.req.param());
      const request = Validation.validate(ClassReportValidation.DECIDE, await body(c));
      await MidSemesterReviewService.decide(p.id, p.semester_id, stage, request, c.get("principal"));
      return c.json({ data: await MidSemesterReportService.get(p.id, p.semester_id, c.get("principal")) });
    };
  }
}
