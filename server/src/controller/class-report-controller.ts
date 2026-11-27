import { ClassReportStage } from "../constants/class-report";
import type { Context } from "hono";
import { ClassReportService } from "../service/class-report-service";
import { ClassReportDeliveryService } from "../service/class-report-delivery-service";
import { ClassReportPublicationService } from "../service/class-report-publication-service";
import { ClassReportReviewService } from "../service/class-report-review-service";
import { ClassReportSheetService } from "../service/class-report-sheet-service";
import { ClassReportProgressService } from "../service/class-report-progress-service";
import { StudentReportService } from "../service/student-report-service";
import { ClassSubjectService } from "../service/class-subject-service";
import type { AuthVariables } from "../type/hono-context";
import { ClassValidation } from "../validation/class-validation";
import { ClassReportValidation } from "../validation/class-report-validation";
import { Validation } from "../validation/validation";

export class ClassReportController {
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
