import type { PeriodKind } from "../constants/class-report";
import { AuthErrorMessage } from "../constants/auth";
import { ClassReportCommand, ClassReportErrorMessage, ClassReportStage, ClassReportStatus, ClassReportDecision, EDITABLE_STATUSES, MidSemesterErrorMessage } from "../constants/class-report";
import { ResponseError } from "../error/response-error";
import type { AuthPrincipal } from "../model/auth-model";
import { Permission } from "../permissions";
import { serializable } from "../utils/iep-transaction";
import type { DecideClassReportRequest, SubmitClassReportRequest } from "../validation/class-report-validation";
import { ClassAccessService } from "./class-access-service";
import { AFTER_APPROVAL, DECIDED, PERMISSION, WAITING } from "./class-report-review-service";
import { ClassReportDeliveryService } from "./class-report-delivery-service";
import { MidSemesterReportService } from "./mid-semester-report-service";
import { SCHOOL_TIME_ZONE } from "../constants/attendance";
import { formatIsoDate, todayIn } from "../utils/date";

// The review of the Mid Semester report of a class, the same as the monthly one: the homeroom teacher sends it once every student is done in every activity,
// the coordinator and then the principal approve it or send it back with the reason. Sending it locks what was written; sending it back opens it again.
export class MidSemesterReviewService {
  static async submit(kind: PeriodKind, classId: string, semesterId: string, request: SubmitClassReportRequest, principal: AuthPrincipal): Promise<void> {
    const context = await MidSemesterReportService.context(kind, classId, semesterId, principal);
    if (!principal.user.permissions.includes(Permission.REPORT_WRITE) || !(await ClassAccessService.isHomeroom(classId, principal))) throw new ResponseError(403, ClassReportErrorMessage.NOT_HOMEROOM);
    if (!(await MidSemesterReportService.readiness(context.reportId, classId)).ready) throw new ResponseError(409, MidSemesterErrorMessage.NOT_READY);
    await serializable(async (tx) => {
      const report = await tx.classReport.findUniqueOrThrow({ where: { id: context.reportId }, select: { id: true, status: true, version: true } });
      if (report.version !== request.expected_version) throw new ResponseError(409, ClassReportErrorMessage.VERSION_CONFLICT);
      if (!EDITABLE_STATUSES.includes(report.status)) throw new ResponseError(409, ClassReportErrorMessage.NOT_EDITABLE);
      await tx.classReport.update({ where: { id: report.id }, data: { status: ClassReportStatus.COORDINATOR_REVIEW, version: { increment: 1 } } });
      await tx.classReportReview.create({ data: { report_id: report.id, decision: ClassReportDecision.SUBMITTED, report_version: report.version + 1, actor_id: principal.user.id } });
    });
  }

  static async decide(kind: PeriodKind, classId: string, semesterId: string, stage: ClassReportStage, request: DecideClassReportRequest, principal: AuthPrincipal): Promise<void> {
    if (!principal.user.permissions.includes(PERMISSION[stage])) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
    const context = await MidSemesterReportService.context(kind, classId, semesterId, principal);
    await serializable(async (tx) => {
      const report = await tx.classReport.findUniqueOrThrow({ where: { id: context.reportId }, select: { id: true, status: true, version: true } });
      if (report.version !== request.expected_version) throw new ResponseError(409, ClassReportErrorMessage.VERSION_CONFLICT);
      if (report.status !== WAITING[stage]) throw new ResponseError(409, ClassReportErrorMessage.NOT_WAITING);
      const next = request.command === ClassReportCommand.APPROVE ? AFTER_APPROVAL[stage] : ClassReportStatus.REVISION_REQUESTED;
      // Approved by the principal it is scheduled for the guardians; sent back, whatever was scheduled is gone.
      const delivery = next === ClassReportStatus.APPROVED ? ClassReportDeliveryService.scheduledOn(formatIsoDate(context.semester.period_end), todayIn(SCHOOL_TIME_ZONE)) : request.command === ClassReportCommand.REQUEST_REVISION ? ClassReportDeliveryService.cleared() : {};
      await tx.classReport.update({ where: { id: report.id }, data: { status: next, version: { increment: 1 }, ...delivery } });
      await tx.classReportReview.create({ data: { report_id: report.id, decision: DECIDED[stage][request.command], comment: request.comment, report_version: report.version + 1, actor_id: principal.user.id } });
    });
  }
}
