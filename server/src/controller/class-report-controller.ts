import { ClassReportErrorMessage } from "../constants/class-report";
import { ResponseError } from "../error/response-error";
import { ClassReportStage } from "../constants/class-report";
import type { Context } from "hono";
import { ClassReportService } from "../service/class-report-service";
import { ClassReportPhotoService } from "../service/class-report-photo-service";
import { ClassReportDeliveryService } from "../service/class-report-delivery-service";
import { ClassReportPublicationService } from "../service/class-report-publication-service";
import { ClassReportTextService } from "../service/class-report-text-service";
import { ClassReportReviewService } from "../service/class-report-review-service";
import { ClassReportSheetService } from "../service/class-report-sheet-service";
import { ClassReportProgressService } from "../service/class-report-progress-service";
import { StudentReportService } from "../service/student-report-service";
import { ClassSubjectService } from "../service/class-subject-service";
import type { AuthVariables } from "../type/hono-context";
import { ClassValidation } from "../validation/class-validation";
import { ClassReportFillValidation } from "../validation/class-report-fill-validation";
import { ClassReportValidation } from "../validation/class-report-validation";
import { Validation } from "../validation/validation";

export class ClassReportController {
  static async texts(c: Context<{ Variables: AuthVariables }>) {
    const query = Validation.validate(ClassReportValidation.TEXT_LIST_QUERY, c.req.query());
    return c.json({ data: await ClassReportTextService.list(query.kind, c.get("principal")) });
  }

  static async textSubjects(c: Context<{ Variables: AuthVariables }>) {
    return c.json({ data: await ClassReportTextService.subjects(c.get("principal")) });
  }

  static async saveText(c: Context<{ Variables: AuthVariables }>) {
    const params = Validation.validate(ClassReportValidation.TEXT_PARAMS, c.req.param());
    const query = Validation.validate(ClassReportValidation.TEXT_QUERY, c.req.query());
    const request = Validation.validate(ClassReportValidation.SAVE_LEVEL_TEXT, await c.req.json().catch(() => null));
    return c.json({ data: await ClassReportTextService.save(params.kind, params.field, params.level, query.subject_id ?? null, query.grade_id ?? null, request, c.get("principal")) });
  }

  static async clearText(c: Context<{ Variables: AuthVariables }>) {
    const params = Validation.validate(ClassReportValidation.TEXT_PARAMS, c.req.param());
    const query = Validation.validate(ClassReportValidation.TEXT_QUERY, c.req.query());
    await ClassReportTextService.clear(params.kind, params.field, params.level, query.subject_id ?? null, query.grade_id ?? null, c.get("principal"));
    return c.json({ data: true });
  }

  static async queue(c: Context<{ Variables: AuthVariables }>) {
    const query = Validation.validate(ClassReportValidation.QUEUE_QUERY, c.req.query());
    return c.json({ data: await ClassReportReviewService.queue(query, c.get("principal")) });
  }

  static async classSubjects(c: Context<{ Variables: AuthVariables }>) {
    const params = Validation.validate(ClassValidation.CLASS_PARAMS, c.req.param());
    return c.json({ data: await ClassSubjectService.forClass(params.id, c.get("principal")) });
  }

  static async report(c: Context<{ Variables: AuthVariables }>) {
    const params = Validation.validate(ClassReportValidation.MONTH_PARAMS, c.req.param());
    return c.json({ data: await ClassReportService.get(params.id, params.month, c.get("principal")) });
  }

  static async saveSubject(c: Context<{ Variables: AuthVariables }>) {
    const params = Validation.validate(ClassReportValidation.SUBJECT_PARAMS, c.req.param());
    const request = Validation.validate(ClassReportValidation.SAVE_SUBJECT, await c.req.json().catch(() => null));
    return c.json({ data: await ClassReportService.saveSubject(params.id, params.month, params.subject_id, request, c.get("principal")) });
  }

  static async submit(c: Context<{ Variables: AuthVariables }>) {
    const params = Validation.validate(ClassReportValidation.MONTH_PARAMS, c.req.param());
    const request = Validation.validate(ClassReportValidation.SUBMIT, await c.req.json().catch(() => null));
    await ClassReportReviewService.submit(params.id, params.month, request, c.get("principal"));
    return c.json({ data: await ClassReportService.get(params.id, params.month, c.get("principal")) });
  }

  static decide(stage: ClassReportStage) {
    return async (c: Context<{ Variables: AuthVariables }>) => {
      const params = Validation.validate(ClassReportValidation.MONTH_PARAMS, c.req.param());
      const request = Validation.validate(ClassReportValidation.DECIDE, await c.req.json().catch(() => null));
      await ClassReportReviewService.decide(params.id, params.month, stage, request, c.get("principal"));
      return c.json({ data: await ClassReportService.get(params.id, params.month, c.get("principal")) });
    };
  }

  static async delivery(c: Context<{ Variables: AuthVariables }>) {
    const params = Validation.validate(ClassReportValidation.MONTH_PARAMS, c.req.param());
    const request = Validation.validate(ClassReportValidation.DELIVERY, await c.req.json().catch(() => null));
    await ClassReportDeliveryService.set(params.id, params.month, request, c.get("principal"));
    return c.json({ data: await ClassReportService.get(params.id, params.month, c.get("principal")) });
  }

  static async resendNotices(c: Context<{ Variables: AuthVariables }>) {
    const params = Validation.validate(ClassReportValidation.MONTH_PARAMS, c.req.param());
    await ClassReportPublicationService.resendNotices(params.id, params.month, c.get("principal"));
    return c.json({ data: await ClassReportService.get(params.id, params.month, c.get("principal")) });
  }

  static async publications(c: Context<{ Variables: AuthVariables }>) {
    const params = Validation.validate(ClassReportValidation.STUDENT_PARAMS, c.req.param());
    return c.json({ data: await ClassReportPublicationService.list(params.id, params.month, params.student_id, c.get("principal")) });
  }

  static async uploadPhoto(c: Context<{ Variables: AuthVariables }>) {
    const params = Validation.validate(ClassReportValidation.STUDENT_PARAMS, c.req.param());
    const body = await c.req.parseBody().catch(() => ({}) as Record<string, string | File>);
    // Nothing but the file is asked for: any other field is refused.
    const { file, ...fields } = body;
    Validation.validate(ClassReportValidation.PHOTO_FORM, fields);
    if (!(file instanceof File)) throw new ResponseError(400, ClassReportErrorMessage.PHOTO_NO_FILE);
    await ClassReportPhotoService.upload(params.id, params.month, params.student_id, file, c.get("principal"));
    return c.json({ data: await StudentReportService.get(params.id, params.month, params.student_id, c.get("principal")) }, 201);
  }

  static async removePhoto(c: Context<{ Variables: AuthVariables }>) {
    const params = Validation.validate(ClassReportValidation.PHOTO_PARAMS, c.req.param());
    await ClassReportPhotoService.remove(params.id, params.month, params.student_id, params.photo_id, c.get("principal"));
    return c.json({ data: await StudentReportService.get(params.id, params.month, params.student_id, c.get("principal")) });
  }

  static async mainPhoto(c: Context<{ Variables: AuthVariables }>) {
    const params = Validation.validate(ClassReportValidation.PHOTO_PARAMS, c.req.param());
    await ClassReportPhotoService.setMain(params.id, params.month, params.student_id, params.photo_id, c.get("principal"));
    return c.json({ data: await StudentReportService.get(params.id, params.month, params.student_id, c.get("principal")) });
  }

  // Shown in the sheet, so inline; kept by no cache.
  static async photo(c: Context<{ Variables: AuthVariables }>) {
    const params = Validation.validate(ClassReportValidation.PHOTO_PARAMS, c.req.param());
    const file = await ClassReportPhotoService.download(params.id, params.month, params.student_id, params.photo_id, c.get("principal"));
    return c.body(file.bytes as unknown as ArrayBuffer, 200, { "Content-Type": file.contentType, "Content-Disposition": "inline", "X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store" });
  }

  static async sheet(c: Context<{ Variables: AuthVariables }>) {
    const params = Validation.validate(ClassReportValidation.STUDENT_PARAMS, c.req.param());
    return c.json({ data: await ClassReportSheetService.forStudent(params.id, params.month, params.student_id, c.get("principal")) });
  }

  static async sheetPdf(c: Context<{ Variables: AuthVariables }>) {
    const params = Validation.validate(ClassReportValidation.STUDENT_PARAMS, c.req.param());
    const file = await ClassReportSheetService.pdf(params.id, params.month, params.student_id, c.get("principal"));
    return c.body(file.bytes as unknown as ArrayBuffer, 200, file.headers);
  }

  static async progress(c: Context<{ Variables: AuthVariables }>) {
    const params = Validation.validate(ClassReportValidation.CLASS_PARAMS, c.req.param());
    const query = Validation.validate(ClassReportValidation.PROGRESS_QUERY, c.req.query());
    return c.json({ data: await ClassReportProgressService.forClass(params.id, query.month, c.get("principal")) });
  }

  static async overview(c: Context<{ Variables: AuthVariables }>) {
    const params = Validation.validate(ClassReportValidation.MONTH_PARAMS, c.req.param());
    return c.json({ data: await StudentReportService.overview(params.id, params.month, c.get("principal")) });
  }

  static async student(c: Context<{ Variables: AuthVariables }>) {
    const params = Validation.validate(ClassReportValidation.STUDENT_PARAMS, c.req.param());
    return c.json({ data: await StudentReportService.get(params.id, params.month, params.student_id, c.get("principal")) });
  }

  static async saveStudent(c: Context<{ Variables: AuthVariables }>) {
    const params = Validation.validate(ClassReportValidation.STUDENT_PARAMS, c.req.param());
    const request = Validation.validate(ClassReportValidation.SAVE_STUDENT, await c.req.json().catch(() => null));
    return c.json({ data: await StudentReportService.save(params.id, params.month, params.student_id, request, c.get("principal")) });
  }

  static async fillMonthly(c: Context<{ Variables: AuthVariables }>) {
    const params = Validation.validate(ClassReportValidation.MONTH_PARAMS, c.req.param());
    const request = Validation.validate(ClassReportFillValidation.MONTHLY, await c.req.json().catch(() => null));
    return c.json({ data: await StudentReportService.fill(params.id, params.month, request, c.get("principal")) });
  }

  static async saveStudentSubject(c: Context<{ Variables: AuthVariables }>) {
    const params = Validation.validate(ClassReportValidation.STUDENT_SUBJECT_PARAMS, c.req.param());
    const request = Validation.validate(ClassReportValidation.SAVE_STUDENT_SUBJECT, await c.req.json().catch(() => null));
    return c.json({ data: await StudentReportService.saveSubject(params.id, params.month, params.student_id, params.subject_id, request, c.get("principal")) });
  }

  static async gradeSetup(c: Context<{ Variables: AuthVariables }>) {
    return c.json({ data: await ClassSubjectService.setup(c.get("principal")) });
  }

  static async gradeSubjects(c: Context<{ Variables: AuthVariables }>) {
    const params = Validation.validate(ClassReportValidation.GRADE_PARAMS, c.req.param());
    return c.json({ data: await ClassSubjectService.forGrade(params.id, c.get("principal")) });
  }

  static async setGradeSubjects(c: Context<{ Variables: AuthVariables }>) {
    const params = Validation.validate(ClassReportValidation.GRADE_PARAMS, c.req.param());
    const request = Validation.validate(ClassReportValidation.SET_SUBJECTS, await c.req.json().catch(() => ({})));
    return c.json({ data: await ClassSubjectService.setForGrade(params.id, request, c.get("principal")) });
  }
}
