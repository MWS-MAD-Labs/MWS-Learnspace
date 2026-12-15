import { ReportPhotoSlot } from "../generated/prisma/client";
import type { Context } from "hono";
import { ClassReportErrorMessage, ClassReportStage, PERIOD_KIND, type PeriodKind } from "../constants/class-report";
import { ResponseError } from "../error/response-error";
import { ClassReportDeliveryService } from "../service/class-report-delivery-service";
import { ClassReportPublicationService } from "../service/class-report-publication-service";
import { MidSemesterPhotoService } from "../service/mid-semester-photo-service";
import { MidSemesterReportService } from "../service/mid-semester-report-service";
import { MidSemesterSheetService } from "../service/mid-semester-sheet-service";
import { MidSemesterReviewService } from "../service/mid-semester-review-service";
import type { AuthVariables } from "../type/hono-context";
import { ClassReportValidation } from "../validation/class-report-validation";
import { MidSemesterReportValidation, SAVE_MID_HEALTH } from "../validation/mid-semester-report-validation";
import { StudentHealthRecordService } from "../service/student-health-record-service";
import { Validation } from "../validation/validation";

type Ctx = Context<{ Variables: AuthVariables }>;

const body = async (c: Ctx) => c.req.json().catch(() => ({}));

// The kind of report a request is for, from the path it came by: the same handlers serve the Mid Semester and the Semester report.
const kindOf = (c: Ctx): PeriodKind => (c.req.path.includes(`/${PERIOD_KIND.MID_SEMESTER.segment}/`) ? "MID_SEMESTER" : "SEMESTER");

const slotOf = (slot: "formal" | "signature") => (slot === "formal" ? ReportPhotoSlot.FORMAL : ReportPhotoSlot.SIGNATURE);

export class MidSemesterReportController {
  static async get(c: Ctx) {
    const p = Validation.validate(MidSemesterReportValidation.PARAMS, c.req.param());
    return c.json({ data: await MidSemesterReportService.get(kindOf(c), p.id, p.semester_id, c.get("principal")) });
  }

  // Send Now: the approved report goes to the guardians today instead of on its day.
  static async delivery(c: Ctx) {
    const p = Validation.validate(MidSemesterReportValidation.PARAMS, c.req.param());
    const request = Validation.validate(ClassReportValidation.DELIVERY, await c.req.json().catch(() => null));
    const context = await MidSemesterReportService.context(kindOf(c), p.id, p.semester_id, c.get("principal"));
    await ClassReportDeliveryService.setMid(p.id, context.reportId, request, c.get("principal"));
    return c.json({ data: await MidSemesterReportService.get(kindOf(c), p.id, p.semester_id, c.get("principal")) });
  }

  static async resendNotices(c: Ctx) {
    const p = Validation.validate(MidSemesterReportValidation.PARAMS, c.req.param());
    await ClassReportPublicationService.assertMaySend(p.id, c.get("principal"));
    const context = await MidSemesterReportService.context(kindOf(c), p.id, p.semester_id, c.get("principal"));
    await ClassReportPublicationService.resendReport(context.reportId);
    return c.json({ data: await MidSemesterReportService.get(kindOf(c), p.id, p.semester_id, c.get("principal")) });
  }

  // What the staff see of the sharing for one student: each copy, the guardians, whether each got the notice and has read it.
  static async publications(c: Ctx) {
    const p = Validation.validate(MidSemesterReportValidation.STUDENT_PARAMS, c.req.param());
    await ClassReportPublicationService.assertMayRead(p.id, p.student_id, c.get("principal"));
    const context = await MidSemesterReportService.context(kindOf(c), p.id, p.semester_id, c.get("principal"));
    return c.json({ data: await ClassReportPublicationService.listOf({ class_id: p.id, kind: kindOf(c), month: context.semester.start_date }, p.student_id) });
  }

  static async overview(c: Ctx) {
    const p = Validation.validate(MidSemesterReportValidation.PARAMS, c.req.param());
    return c.json({ data: await MidSemesterReportService.overview(kindOf(c), p.id, p.semester_id, c.get("principal")) });
  }

  static async student(c: Ctx) {
    const p = Validation.validate(MidSemesterReportValidation.STUDENT_PARAMS, c.req.param());
    return c.json({ data: await MidSemesterReportService.student(kindOf(c), p.id, p.semester_id, p.student_id, c.get("principal")) });
  }

  static async sheet(c: Ctx) {
    const p = Validation.validate(MidSemesterReportValidation.STUDENT_PARAMS, c.req.param());
    return c.json({ data: await MidSemesterSheetService.forStudent(kindOf(c), p.id, p.semester_id, p.student_id, c.get("principal")) });
  }

  static async sheetPdf(c: Ctx) {
    const p = Validation.validate(MidSemesterReportValidation.STUDENT_PARAMS, c.req.param());
    const query = Validation.validate(MidSemesterReportValidation.PDF_QUERY, c.req.query());
    const file = await MidSemesterSheetService.pdf(kindOf(c), p.id, p.semester_id, p.student_id, c.get("principal"), query.inline === "1", query.family === "1");
    return c.body(file.bytes as unknown as ArrayBuffer, 200, file.headers);
  }

  static async uploadMain(c: Ctx) {
    const p = Validation.validate(MidSemesterReportValidation.SLOT_PARAMS, c.req.param());
    const form = await c.req.parseBody().catch(() => ({}) as Record<string, string | File>);
    const { file, ...fields } = form;
    Validation.validate(ClassReportValidation.PHOTO_FORM, fields);
    if (!(file instanceof File)) throw new ResponseError(400, ClassReportErrorMessage.PHOTO_NO_FILE);
    await MidSemesterPhotoService.uploadMain(kindOf(c), p.id, p.semester_id, p.student_id, slotOf(p.slot), file, c.get("principal"));
    return c.json({ data: await MidSemesterReportService.student(kindOf(c), p.id, p.semester_id, p.student_id, c.get("principal")) }, 201);
  }

  static async removeMain(c: Ctx) {
    const p = Validation.validate(MidSemesterReportValidation.SLOT_PARAMS, c.req.param());
    await MidSemesterPhotoService.removeMain(kindOf(c), p.id, p.semester_id, p.student_id, slotOf(p.slot), c.get("principal"));
    return c.json({ data: await MidSemesterReportService.student(kindOf(c), p.id, p.semester_id, p.student_id, c.get("principal")) });
  }

  static async mainPhoto(c: Ctx) {
    const p = Validation.validate(MidSemesterReportValidation.SLOT_PARAMS, c.req.param());
    const file = await MidSemesterPhotoService.downloadMain(kindOf(c), p.id, p.semester_id, p.student_id, slotOf(p.slot), c.get("principal"));
    return c.body(file.bytes as unknown as ArrayBuffer, 200, { "Content-Type": file.contentType, "Content-Disposition": "inline", "X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store" });
  }

  static async uploadPhoto(c: Ctx) {
    const p = Validation.validate(MidSemesterReportValidation.STUDENT_ACTIVITY_PARAMS, c.req.param());
    const form = await c.req.parseBody().catch(() => ({}) as Record<string, string | File>);
    // Nothing but the file is asked for: any other field is refused.
    const { file, ...fields } = form;
    Validation.validate(ClassReportValidation.PHOTO_FORM, fields);
    if (!(file instanceof File)) throw new ResponseError(400, ClassReportErrorMessage.PHOTO_NO_FILE);
    await MidSemesterPhotoService.upload(kindOf(c), p.id, p.semester_id, p.student_id, p.subject_id, file, c.get("principal"));
    return c.json({ data: await MidSemesterReportService.student(kindOf(c), p.id, p.semester_id, p.student_id, c.get("principal")) }, 201);
  }

  static async removePhoto(c: Ctx) {
    const p = Validation.validate(MidSemesterReportValidation.PHOTO_PARAMS, c.req.param());
    await MidSemesterPhotoService.remove(kindOf(c), p.id, p.semester_id, p.student_id, p.subject_id, p.photo_id, c.get("principal"));
    return c.json({ data: await MidSemesterReportService.student(kindOf(c), p.id, p.semester_id, p.student_id, c.get("principal")) });
  }

  static async photo(c: Ctx) {
    const p = Validation.validate(MidSemesterReportValidation.PHOTO_PARAMS, c.req.param());
    const file = await MidSemesterPhotoService.download(kindOf(c), p.id, p.semester_id, p.student_id, p.subject_id, p.photo_id, c.get("principal"));
    return c.body(file.bytes as unknown as ArrayBuffer, 200, { "Content-Type": file.contentType, "Content-Disposition": "inline", "X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store" });
  }

  // The Gallery of an event of the narrative (Excellence), added by the homeroom teacher.
  static async uploadEventPhoto(c: Ctx) {
    const p = Validation.validate(MidSemesterReportValidation.STUDENT_EVENT_PARAMS, c.req.param());
    const form = await c.req.parseBody().catch(() => ({}) as Record<string, string | File>);
    const { file, ...fields } = form;
    Validation.validate(ClassReportValidation.PHOTO_FORM, fields);
    if (!(file instanceof File)) throw new ResponseError(400, ClassReportErrorMessage.PHOTO_NO_FILE);
    await MidSemesterPhotoService.uploadEvent(kindOf(c), p.id, p.semester_id, p.student_id, p.event_id, file, c.get("principal"));
    return c.json({ data: await MidSemesterReportService.student(kindOf(c), p.id, p.semester_id, p.student_id, c.get("principal")) }, 201);
  }

  static async removeEventPhoto(c: Ctx) {
    const p = Validation.validate(MidSemesterReportValidation.EVENT_PHOTO_PARAMS, c.req.param());
    await MidSemesterPhotoService.removeEvent(kindOf(c), p.id, p.semester_id, p.student_id, p.event_id, p.photo_id, c.get("principal"));
    return c.json({ data: await MidSemesterReportService.student(kindOf(c), p.id, p.semester_id, p.student_id, c.get("principal")) });
  }

  static async eventPhoto(c: Ctx) {
    const p = Validation.validate(MidSemesterReportValidation.EVENT_PHOTO_PARAMS, c.req.param());
    const file = await MidSemesterPhotoService.downloadEvent(kindOf(c), p.id, p.semester_id, p.student_id, p.event_id, p.photo_id, c.get("principal"));
    return c.body(file.bytes as unknown as ArrayBuffer, 200, { "Content-Type": file.contentType, "Content-Disposition": "inline", "X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store" });
  }

  // The health the report keeps for the student, changed by the homeroom teacher or taken again from Central.
  static async saveHealth(c: Ctx) {
    const p = Validation.validate(MidSemesterReportValidation.STUDENT_PARAMS, c.req.param());
    const request = Validation.validate(SAVE_MID_HEALTH, await c.req.json().catch(() => null));
    await StudentHealthRecordService.save(kindOf(c), p.id, p.semester_id, p.student_id, request, c.get("principal"));
    return c.json({ data: await MidSemesterReportService.student(kindOf(c), p.id, p.semester_id, p.student_id, c.get("principal")) });
  }

  static async refreshHealth(c: Ctx) {
    const p = Validation.validate(MidSemesterReportValidation.STUDENT_PARAMS, c.req.param());
    await StudentHealthRecordService.refresh(kindOf(c), p.id, p.semester_id, p.student_id, c.get("principal"));
    return c.json({ data: await MidSemesterReportService.student(kindOf(c), p.id, p.semester_id, p.student_id, c.get("principal")) });
  }

  static async submit(c: Ctx) {
    const p = Validation.validate(MidSemesterReportValidation.PARAMS, c.req.param());
    const request = Validation.validate(ClassReportValidation.SUBMIT, await body(c));
    await MidSemesterReviewService.submit(kindOf(c), p.id, p.semester_id, request, c.get("principal"));
    return c.json({ data: await MidSemesterReportService.get(kindOf(c), p.id, p.semester_id, c.get("principal")) });
  }

  static decide(stage: ClassReportStage) {
    return async (c: Ctx) => {
      const p = Validation.validate(MidSemesterReportValidation.PARAMS, c.req.param());
      const request = Validation.validate(ClassReportValidation.DECIDE, await body(c));
      await MidSemesterReviewService.decide(kindOf(c), p.id, p.semester_id, stage, request, c.get("principal"));
      return c.json({ data: await MidSemesterReportService.get(kindOf(c), p.id, p.semester_id, c.get("principal")) });
    };
  }
}
