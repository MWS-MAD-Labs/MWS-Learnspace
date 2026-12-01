import { ClassReportCommand, ClassReportDecision, ClassReportQueue, ClassReportErrorMessage, ClassReportStage, ClassReportStatus, EDITABLE_STATUSES, ReportProgress } from "../constants/class-report";
import { AuthErrorMessage } from "../constants/auth";
import { ResponseError } from "../error/response-error";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import type { ClassReportQueueResponse, ClassReportReviewResponse } from "../model/class-report-model";
import { Permission } from "../permissions";
import { serializable } from "../utils/iep-transaction";
import type { ClassReportQueueQuery, DecideClassReportRequest, SubmitClassReportRequest } from "../validation/class-report-validation";
import { SCHOOL_TIME_ZONE } from "../constants/attendance";
import { todayIn } from "../utils/date";
import { ClassAccessService } from "./class-access-service";
import { ClassReportDeliveryService } from "./class-report-delivery-service";
import { UnitScopeService } from "./unit-scope-service";
import { StudentReportService } from "./student-report-service";

const monthStart = (month: string) => new Date(`${month}-01T00:00:00.000Z`);

// The permission each stage needs, and the status in which a report waits for it.
export const PERMISSION: Record<ClassReportStage, Permission> = { [ClassReportStage.COORDINATOR]: Permission.REPORT_MANAGE, [ClassReportStage.DIRECTOR]: Permission.REPORT_APPROVE };
export const WAITING: Record<ClassReportStage, ClassReportStatus> = { [ClassReportStage.COORDINATOR]: ClassReportStatus.COORDINATOR_REVIEW, [ClassReportStage.DIRECTOR]: ClassReportStatus.DIRECTOR_REVIEW };
// What the trail calls a decision, which tells the stage it was made in.
export const DECIDED: Record<ClassReportStage, Record<ClassReportCommand, ClassReportDecision>> = {
  [ClassReportStage.COORDINATOR]: { [ClassReportCommand.APPROVE]: ClassReportDecision.COORDINATOR_APPROVED, [ClassReportCommand.REQUEST_REVISION]: ClassReportDecision.COORDINATOR_REVISION_REQUESTED },
  [ClassReportStage.DIRECTOR]: { [ClassReportCommand.APPROVE]: ClassReportDecision.DIRECTOR_APPROVED, [ClassReportCommand.REQUEST_REVISION]: ClassReportDecision.DIRECTOR_REVISION_REQUESTED },
};
export const AFTER_APPROVAL: Record<ClassReportStage, ClassReportStatus> = { [ClassReportStage.COORDINATOR]: ClassReportStatus.DIRECTOR_REVIEW, [ClassReportStage.DIRECTOR]: ClassReportStatus.APPROVED };

// The review of the monthly report of a class: the homeroom teacher sends it once every student is done, the coordinator and then the principal
// approve it or send it back with the reason. Sending it locks what was written; sending it back opens it again.
export class ClassReportReviewService {
  // The person is a homeroom teacher of the class; a supporting homeroom teacher is not.
  static isHomeroom(classId: string, principal: AuthPrincipal): Promise<boolean> {
    return ClassAccessService.isHomeroom(classId, principal);
  }

  // How many students are not yet done in every subject and the homeroom parts; the report is ready when there are some students, some subjects, and none left.
  static async readiness(classId: string, month: string, principal: AuthPrincipal): Promise<{ ready: boolean; notReady: number }> {
    const overview = await StudentReportService.overview(classId, month, principal);
    const notReady = overview.students.filter((row) => row.homeroom !== ReportProgress.DONE || Object.values(row.subjects).some((value) => value !== ReportProgress.DONE)).length;
    return { ready: overview.students.length > 0 && overview.subjects.length > 0 && notReady === 0, notReady };
  }

  // The person may approve or send back a report at the stage it waits at.
  static canReview(status: ClassReportStatus, permissions: readonly string[]): boolean {
    return (status === WAITING[ClassReportStage.COORDINATOR] && permissions.includes(PERMISSION[ClassReportStage.COORDINATOR])) || (status === WAITING[ClassReportStage.DIRECTOR] && permissions.includes(PERMISSION[ClassReportStage.DIRECTOR]));
  }

  // The reports of the classes in the reach of the reviewer, oldest change first: those waiting at their stage, sent back, approved, or all that were sent.
  static async queue(query: ClassReportQueueQuery, principal: AuthPrincipal): Promise<ClassReportQueueResponse> {
    const held = Object.values(ClassReportStage).filter((stage) => principal.user.permissions.includes(PERMISSION[stage]));
    const stage = query.stage ?? held[0];
    if (!stage || !principal.user.permissions.includes(PERMISSION[stage])) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
    const status =
      query.queue === ClassReportQueue.AWAITING
        ? { status: WAITING[stage] }
        : query.queue === ClassReportQueue.REVISION_REQUESTED
          ? { status: ClassReportStatus.REVISION_REQUESTED }
          : query.queue === ClassReportQueue.APPROVED
            ? { status: ClassReportStatus.APPROVED }
            : { status: { not: ClassReportStatus.DRAFT } };
    const where = { ...status, class: UnitScopeService.classWhere(await UnitScopeService.of(principal)) };
    const total = await prismaClient.classReport.count({ where });
    const rows = await prismaClient.classReport.findMany({
      where,
      select: { kind: true, semester_id: true, month: true, status: true, updated_at: true, class: { select: { id: true, name: true, grade: { select: { name: true } } } } },
      orderBy: [{ updated_at: "asc" }, { id: "asc" }],
      skip: (query.page - 1) * query.size,
      take: query.size,
    });
    return {
      items: rows.map((row) => ({ kind: row.kind, semester_id: row.semester_id, class: { id: row.class.id, name: row.class.name, grade_name: row.class.grade.name }, month: row.month.toISOString().slice(0, 7), status: row.status, updated_at: row.updated_at.toISOString() })),
      paging: { page: query.page, size: query.size, total, total_pages: Math.ceil(total / query.size) },
    };
  }

  static async reviews(reportId: string): Promise<ClassReportReviewResponse[]> {
    const rows = await prismaClient.classReportReview.findMany({ where: { report_id: reportId }, orderBy: { created_at: "desc" }, select: { decision: true, comment: true, created_at: true, actor: { select: { full_name: true, email: true } } } });
    return rows.map((row) => ({ decision: row.decision, comment: row.comment, actor_name: row.actor.full_name ?? row.actor.email, created_at: row.created_at.toISOString() }));
  }

  static async submit(classId: string, month: string, request: SubmitClassReportRequest, principal: AuthPrincipal): Promise<void> {
    await ClassAccessService.assertActiveClass(classId);
    await ClassAccessService.assertCanSee(classId, principal);
    if (!principal.user.permissions.includes(Permission.REPORT_WRITE) || !(await ClassReportReviewService.isHomeroom(classId, principal))) throw new ResponseError(403, ClassReportErrorMessage.NOT_HOMEROOM);
    if (!(await ClassReportReviewService.readiness(classId, month, principal)).ready) throw new ResponseError(409, ClassReportErrorMessage.NOT_READY);
    await serializable(async (tx) => {
      const report = await tx.classReport.findUnique({ where: { class_id_kind_month: { kind: "MONTHLY", class_id: classId, month: monthStart(month) } }, select: { id: true, status: true, version: true } });
      if (!report) throw new ResponseError(404, ClassReportErrorMessage.SECTION_NOT_FOUND);
      if (report.version !== request.expected_version) throw new ResponseError(409, ClassReportErrorMessage.VERSION_CONFLICT);
      if (!EDITABLE_STATUSES.includes(report.status)) throw new ResponseError(409, ClassReportErrorMessage.NOT_EDITABLE);
      await tx.classReport.update({ where: { id: report.id }, data: { status: ClassReportStatus.COORDINATOR_REVIEW, version: { increment: 1 } } });
      await tx.classReportReview.create({ data: { report_id: report.id, decision: ClassReportDecision.SUBMITTED, report_version: report.version + 1, actor_id: principal.user.id } });
    });
  }

  static async decide(classId: string, month: string, stage: ClassReportStage, request: DecideClassReportRequest, principal: AuthPrincipal): Promise<void> {
    await ClassAccessService.assertActiveClass(classId);
    await ClassAccessService.assertCanSee(classId, principal);
    if (!principal.user.permissions.includes(PERMISSION[stage])) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
    await serializable(async (tx) => {
      const report = await tx.classReport.findUnique({ where: { class_id_kind_month: { kind: "MONTHLY", class_id: classId, month: monthStart(month) } }, select: { id: true, status: true, version: true } });
      if (!report) throw new ResponseError(404, ClassReportErrorMessage.SECTION_NOT_FOUND);
      if (report.version !== request.expected_version) throw new ResponseError(409, ClassReportErrorMessage.VERSION_CONFLICT);
      if (report.status !== WAITING[stage]) throw new ResponseError(409, ClassReportErrorMessage.NOT_WAITING);
      const next = request.command === ClassReportCommand.APPROVE ? AFTER_APPROVAL[stage] : ClassReportStatus.REVISION_REQUESTED;
      // Approved by the principal it is scheduled for the guardians; sent back, whatever was scheduled is gone.
      const delivery = next === ClassReportStatus.APPROVED ? ClassReportDeliveryService.scheduled(month, todayIn(SCHOOL_TIME_ZONE)) : request.command === ClassReportCommand.REQUEST_REVISION ? ClassReportDeliveryService.cleared() : {};
      await tx.classReport.update({ where: { id: report.id }, data: { status: next, version: { increment: 1 }, ...delivery } });
      await tx.classReportReview.create({ data: { report_id: report.id, decision: DECIDED[stage][request.command], comment: request.comment, report_version: report.version + 1, actor_id: principal.user.id } });
    });
  }
}
