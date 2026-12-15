import { ClassReportDeliveryState, ClassReportErrorMessage, ClassReportStatus } from "../constants/class-report";
import { ReportFinalCheckService } from "./report-final-check-service";
import { AuthErrorMessage } from "../constants/auth";
import { ResponseError } from "../error/response-error";
import { IepNoticeState, IepPublicationStatus, type ClassReportKind } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import type { ClassReportPublicationResponse } from "../model/class-report-model";
import { Permission } from "../permissions";
import { serializable } from "../utils/iep-transaction";
import { ClassAccessService } from "./class-access-service";
import { ClassReportNoticeService } from "./class-report-notice-service";
import { ClassReportSheetService } from "./class-report-sheet-service";
import { MidSemesterSheetService } from "./mid-semester-sheet-service";

const monthStart = (month: string) => new Date(`${month}-01T00:00:00.000Z`);

// Sharing the approved monthly report of a class with the guardians: each student with a guardian gets a copy of their sheet as it is now, kept
// as it was, which their guardians read in the portal. A report shared again after it was sent back replaces the copy before it.
export class ClassReportPublicationService {
  // Whoever sends the report: the homeroom teacher of the class, or the one who manages the reports.
  static async maySend(classId: string, principal: AuthPrincipal): Promise<boolean> {
    const permissions = principal.user.permissions;
    if (permissions.includes(Permission.REPORT_MANAGE)) return true;
    return permissions.includes(Permission.REPORT_WRITE) && (await ClassAccessService.isHomeroom(classId, principal));
  }

  static async assertMaySend(classId: string, principal: AuthPrincipal): Promise<void> {
    await ClassAccessService.assertActiveClass(classId);
    await ClassAccessService.assertCanSee(classId, principal);
    if (!(await ClassReportPublicationService.maySend(classId, principal))) throw new ResponseError(403, ClassReportErrorMessage.NOT_SENDER);
  }

  // The one path every sending takes: Send Now, and the day that was scheduled. `expectedVersion` is null for the schedule, which asks no one.
  static async issue(classId: string, month: string, userId: string, expectedVersion: number | null): Promise<void> {
    const report = await prismaClient.classReport.findUnique({ where: { class_id_kind_month: { kind: "MONTHLY", class_id: classId, month: monthStart(month) } }, select: { id: true } });
    if (!report) throw new ResponseError(404, ClassReportErrorMessage.SECTION_NOT_FOUND);
    await ClassReportPublicationService.issueReport(report.id, userId, expectedVersion);
  }

  // The same for a report of either kind, found by its id: each student with a guardian gets the sheet of their kind as it is now.
  static async issueReport(reportId: string, userId: string, expectedVersion: number | null): Promise<void> {
    const report = await prismaClient.classReport.findUniqueOrThrow({ where: { id: reportId }, select: { id: true, kind: true, class_id: true } });
    const classId = report.class_id;
    // A report goes only once its Final Check is through: the photos every student needs (ReportFinalCheckService).
    if (await ReportFinalCheckService.short(report.id)) throw new ResponseError(409, report.kind === "MONTHLY" ? ClassReportErrorMessage.PHOTOS_MISSING : ClassReportErrorMessage.PERIOD_PHOTOS_MISSING);
    // The students with a guardian who can read it, and the sheet of each as it is now: read before the transaction, as the report is locked once approved.
    const guardians = await prismaClient.guardian.findMany({ where: { is_active: true, student: { class_id: classId, is_active: true } }, select: { student_id: true } });
    const studentIds = [...new Set(guardians.map((row) => row.student_id))];
    if (studentIds.length === 0) throw new ResponseError(409, ClassReportErrorMessage.NO_GUARDIAN);
    const sheets = new Map<string, object>();
    for (const studentId of studentIds) sheets.set(studentId, report.kind !== "MONTHLY" ? await MidSemesterSheetService.build(report.id, studentId) : await ClassReportSheetService.build(report.id, studentId));

    const created = await serializable(async (tx) => {
      const current = await tx.classReport.findUniqueOrThrow({ where: { id: report.id }, select: { status: true, version: true, delivery_state: true } });
      if (expectedVersion !== null && current.version !== expectedVersion) throw new ResponseError(409, ClassReportErrorMessage.VERSION_CONFLICT);
      if (current.status !== ClassReportStatus.APPROVED) throw new ResponseError(409, ClassReportErrorMessage.NOT_APPROVED);
      if (current.delivery_state === ClassReportDeliveryState.SENT) throw new ResponseError(409, ClassReportErrorMessage.ALREADY_SENT);
      const made: { id: string; studentId: string }[] = [];
      for (const studentId of studentIds) {
        const last = await tx.classReportPublication.aggregate({ where: { report_id: report.id, student_id: studentId }, _max: { number: true } });
        await tx.classReportPublication.updateMany({ where: { report_id: report.id, student_id: studentId, status: IepPublicationStatus.PUBLISHED }, data: { status: IepPublicationStatus.SUPERSEDED, superseded_at: new Date() } });
        const row = await tx.classReportPublication.create({ data: { report_id: report.id, student_id: studentId, number: (last._max.number ?? 0) + 1, snapshot: sheets.get(studentId)! as object, published_by_id: userId }, select: { id: true } });
        made.push({ id: row.id, studentId });
      }
      await tx.classReport.update({ where: { id: report.id }, data: { delivery_state: ClassReportDeliveryState.SENT, delivery_note: null } });
      return made;
    });
    // A mail that fails never undoes the sharing: the staff see which addresses did not get it and send it again.
    await Promise.allSettled(created.map((row) => ClassReportNoticeService.published(row.studentId, row.id)));
  }

  // The publications that are current: one for each student who has the report now.
  static async current(reportId: string) {
    return prismaClient.classReportPublication.findMany({ where: { report_id: reportId, status: IepPublicationStatus.PUBLISHED }, select: { id: true, student_id: true, published_at: true } });
  }

  // Guardians of the students that have the report, and how many of them read it; for a report not yet sent, the guardians it will go to.
  static async counts(reportId: string, classId: string): Promise<{ guardians: number; acknowledged: number; sentAt: Date | null; waiting: number; failed: number }> {
    const current = await ClassReportPublicationService.current(reportId);
    const studentIds = current.length > 0 ? current.map((row) => row.student_id) : undefined;
    const guardians = await prismaClient.guardian.count({ where: { is_active: true, student: studentIds ? { id: { in: studentIds } } : { class_id: classId, is_active: true } } });
    const acknowledged = await prismaClient.classReportAcknowledgment.count({ where: { publication: { report_id: reportId, status: IepPublicationStatus.PUBLISHED } } });
    let waiting = 0;
    let failed = 0;
    for (const row of current) waiting += (await ClassReportNoticeService.waiting(row.student_id, row.id)).length;
    for (const row of current) failed += await prismaClient.classReportNotice.count({ where: { publication_id: row.id, state: IepNoticeState.FAILED } });
    const sentAt = current.length === 0 ? null : new Date(Math.max(...current.map((row) => row.published_at.getTime())));
    return { guardians, acknowledged, sentAt, waiting, failed };
  }

  // The notice again to the guardians who did not get it, for every student of the report.
  static async resendNotices(classId: string, month: string, principal: AuthPrincipal): Promise<void> {
    await ClassReportPublicationService.assertMaySend(classId, principal);
    const report = await prismaClient.classReport.findUnique({ where: { class_id_kind_month: { kind: "MONTHLY", class_id: classId, month: monthStart(month) } }, select: { id: true } });
    if (!report) throw new ResponseError(404, ClassReportErrorMessage.SECTION_NOT_FOUND);
    await ClassReportPublicationService.resendReport(report.id);
  }

  static async resendReport(reportId: string): Promise<void> {
    const current = await ClassReportPublicationService.current(reportId);
    let sent = 0;
    for (const row of current) {
      if ((await ClassReportNoticeService.waiting(row.student_id, row.id)).length === 0) continue;
      await ClassReportNoticeService.resend(row.student_id, row.id);
      sent += 1;
    }
    if (sent === 0) throw new ResponseError(409, ClassReportErrorMessage.NOTHING_TO_RESEND);
  }

  // What the staff see of the sharing for one student: each publication, the guardians, whether each got the notice and whether each has read it.
  static async list(classId: string, month: string, studentId: string, principal: AuthPrincipal): Promise<{ items: ClassReportPublicationResponse[] }> {
    await ClassReportPublicationService.assertMayRead(classId, studentId, principal);
    return ClassReportPublicationService.listOf({ class_id: classId, kind: "MONTHLY", month: monthStart(month) }, studentId);
  }

  static async assertMayRead(classId: string, studentId: string, principal: AuthPrincipal): Promise<void> {
    await ClassAccessService.assertActiveClass(classId);
    await ClassAccessService.assertCanSee(classId, principal);
    if (!principal.user.permissions.includes(Permission.REPORT_READ)) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
    const student = await prismaClient.student.findFirst({ where: { id: studentId, class_id: classId }, select: { id: true } });
    if (!student) throw new ResponseError(404, ClassReportErrorMessage.STUDENT_NOT_IN_CLASS);
  }

  // The publications of a student for the report named (its class, kind and first day).
  static async listOf(report: { class_id: string; kind: ClassReportKind; month: Date }, studentId: string): Promise<{ items: ClassReportPublicationResponse[] }> {
    const publications = await prismaClient.classReportPublication.findMany({
      where: { student_id: studentId, report: { class_id: report.class_id, kind: report.kind, month: report.month } },
      orderBy: { number: "desc" },
      include: { published_by: { select: { full_name: true, email: true } }, acknowledgments: { select: { guardian_id: true, acknowledged_at: true } }, notices: { select: { email: true, state: true, error: true, created_at: true } } },
    });
    const guardians = await prismaClient.guardian.findMany({ where: { student_id: studentId }, select: { id: true, full_name: true, relationship: true, is_active: true, email: true }, orderBy: [{ is_primary: "desc" }, { full_name: "asc" }] });
    return {
      items: publications.map((publication) => {
        const read = new Map(publication.acknowledgments.map((item) => [item.guardian_id, item.acknowledged_at]));
        return {
          id: publication.id,
          number: publication.number,
          status: publication.status,
          published_at: publication.published_at.toISOString(),
          published_by: { name: publication.published_by.full_name ?? publication.published_by.email },
          // Those who can read it now, and those who read it before they were deactivated.
          guardians: guardians
            .filter((guardian) => guardian.is_active || read.has(guardian.id))
            .map((guardian) => {
              const notice = publication.notices.find((item) => item.email === guardian.email);
              return { id: guardian.id, full_name: guardian.full_name, relationship: guardian.relationship, acknowledged_at: read.get(guardian.id)?.toISOString() ?? null, notice: notice ? { state: notice.state, at: notice.created_at.toISOString(), error: notice.error } : null };
            }),
        };
      }),
    };
  }
}
