import { ClassReportDeliveryState } from "../generated/prisma/client";
import { ClassReportErrorMessage, ClassReportStatus } from "../constants/class-report";
import { ClassNarrativeErrorMessage, NarrativePart } from "../constants/class-narrative";
import { AuthErrorMessage } from "../constants/auth";
import { ResponseError } from "../error/response-error";
import { ClassReportKind } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import type { CustomEditResponse } from "../model/class-narrative-model";
import type { StudentReportResponse } from "../model/class-report-model";
import { Permission } from "../permissions";
import { serializable } from "../utils/iep-transaction";
import type { EditNarrativePartRequest, ResetNarrativePartRequest, ReviewCustomEditsRequest } from "../validation/class-narrative-validation";
import { ClassNarrativeService } from "./class-narrative-service";
import { StudentReportService } from "./student-report-service";

const monthStart = (month: string) => new Date(`${month}-01T00:00:00.000Z`);
const subjectKey = (subjectId: string | undefined) => subjectId ?? "";

// A part of the report of one student written on its own once the narrative is approved: it needs a reason, it stays when the narrative is approved
// again, and the report is held back from the guardians until the editor has looked at it.
export class ClassNarrativeEditService {
  static async edit(classId: string, month: string, studentId: string, request: EditNarrativePartRequest, principal: AuthPrincipal): Promise<StudentReportResponse> {
    const report = await ClassNarrativeEditService.openFor(classId, month, studentId, request.field, request.subject_id, principal, "write");
    await serializable(async (tx) => {
      const row = (await tx.studentReport.findUnique({ where: { report_id_student_id: { report_id: report.id, student_id: studentId } }, select: { id: true } })) ?? (await tx.studentReport.create({ data: { report_id: report.id, student_id: studentId, version: 0 }, select: { id: true } }));
      await ClassNarrativeEditService.write(tx, row.id, request.field, request.subject_id, request.text, principal.user.id);
      await tx.classReportCustomEdit.upsert({
        where: { student_report_id_subject_key_field: { student_report_id: row.id, subject_key: subjectKey(request.subject_id), field: request.field } },
        create: { student_report_id: row.id, subject_key: subjectKey(request.subject_id), field: request.field, reason: request.reason, edited_by_id: principal.user.id },
        update: { reason: request.reason, edited_by_id: principal.user.id, reviewed_at: null, reviewed_by_id: null },
      });
    });
    return StudentReportService.get(classId, month, studentId, principal);
  }

  // Back to the words of the narrative: the writer of the part, or the editor, may.
  static async reset(classId: string, month: string, studentId: string, request: ResetNarrativePartRequest, principal: AuthPrincipal): Promise<StudentReportResponse> {
    const report = await ClassNarrativeEditService.openFor(classId, month, studentId, request.field, request.subject_id, principal, "reset");
    const narrative = await prismaClient.classNarrative.findUnique({ where: { class_id_kind_month: { class_id: classId, kind: ClassReportKind.MONTHLY, month: monthStart(month) } }, select: { id: true } });
    if (!narrative) throw new ResponseError(404, ClassNarrativeErrorMessage.NARRATIVE_NOT_FOUND);
    const student = await prismaClient.student.findFirstOrThrow({ where: { id: studentId, class_id: classId, is_active: true }, select: { nick_name: true } });
    const { highlights, home } = ClassNarrativeService.resolve(await ClassNarrativeService.load(narrative.id), student.nick_name, studentId);
    const text = request.field === NarrativePart.ACCOMPLISHMENTS ? highlights.get(request.subject_id!) : home[request.field];
    await serializable(async (tx) => {
      const row = await tx.studentReport.findUnique({ where: { report_id_student_id: { report_id: report.id, student_id: studentId } }, select: { id: true } });
      const edit = row ? await tx.classReportCustomEdit.findUnique({ where: { student_report_id_subject_key_field: { student_report_id: row.id, subject_key: subjectKey(request.subject_id), field: request.field } }, select: { id: true } }) : null;
      if (!row || !edit) throw new ResponseError(404, ClassNarrativeErrorMessage.EDIT_NOT_FOUND);
      if (text !== undefined) await ClassNarrativeEditService.write(tx, row.id, request.field, request.subject_id, text, principal.user.id);
      await tx.classReportCustomEdit.delete({ where: { id: edit.id } });
    });
    return StudentReportService.get(classId, month, studentId, principal);
  }

  // The parts written for students that the editor has not yet looked at, oldest first.
  static async pending(classId: string, month: string, principal: AuthPrincipal): Promise<CustomEditResponse[]> {
    const context = await StudentReportService.open(classId, month, principal);
    const rows = await prismaClient.classReportCustomEdit.findMany({
      where: { reviewed_at: null, student_report: { report_id: context.reportId } },
      orderBy: [{ created_at: "asc" }, { id: "asc" }],
      select: { id: true, subject_key: true, field: true, reason: true, created_at: true, edited_by: { select: { full_name: true, email: true } }, student_report: { select: { student: { select: { id: true, full_name: true } } } } },
    });
    const names = new Map((await prismaClient.subject.findMany({ where: { id: { in: rows.map((row) => row.subject_key).filter((key) => key !== "") } }, select: { id: true, name: true } })).map((row) => [row.id, row.name]));
    return rows.map((row) => ({ id: row.id, student: row.student_report.student, subject_name: row.subject_key === "" ? null : (names.get(row.subject_key) ?? null), field: row.field, reason: row.reason, edited_by_name: row.edited_by.full_name ?? row.edited_by.email, created_at: row.created_at.toISOString() }));
  }

  // The editor has looked at these; once none is left the report goes to the guardians on its day.
  static async review(classId: string, month: string, request: ReviewCustomEditsRequest, principal: AuthPrincipal): Promise<number> {
    const context = await StudentReportService.open(classId, month, principal);
    if (!principal.user.permissions.includes(Permission.REPORT_MANAGE)) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
    const done = await prismaClient.classReportCustomEdit.updateMany({ where: { id: { in: request.ids }, reviewed_at: null, student_report: { report_id: context.reportId } }, data: { reviewed_at: new Date(), reviewed_by_id: principal.user.id } });
    return done.count;
  }

  // The report must be approved from the narrative and not yet sent; the person writes this part (or, to reset, is the editor).
  private static async openFor(classId: string, month: string, studentId: string, field: NarrativePart, subjectId: string | undefined, principal: AuthPrincipal, action: "write" | "reset") {
    const context = await StudentReportService.open(classId, month, principal);
    const report = await prismaClient.classReport.findUniqueOrThrow({ where: { id: context.reportId }, select: { id: true, status: true, delivery_state: true } });
    if (report.status !== ClassReportStatus.APPROVED) throw new ResponseError(409, ClassNarrativeErrorMessage.NOT_APPROVED_YET);
    if (report.delivery_state === ClassReportDeliveryState.SENT) throw new ResponseError(409, ClassNarrativeErrorMessage.ALREADY_SENT);
    const permissions = principal.user.permissions;
    const writes = permissions.includes(Permission.REPORT_WRITE) && (field === NarrativePart.ACCOMPLISHMENTS ? (context.writers.get(subjectId ?? "") ?? []).includes(principal.claims.sub) : context.homeroom.includes(principal.claims.sub));
    if (!writes && !(action === "reset" && permissions.includes(Permission.REPORT_MANAGE))) throw new ResponseError(403, ClassNarrativeErrorMessage.NOT_PART_WRITER);
    if (field === NarrativePart.ACCOMPLISHMENTS && !context.writers.has(subjectId ?? "")) throw new ResponseError(404, ClassReportErrorMessage.SECTION_NOT_FOUND);
    const student = await prismaClient.student.count({ where: { id: studentId, class_id: classId, is_active: true } });
    if (student === 0) throw new ResponseError(404, ClassReportErrorMessage.STUDENT_NOT_IN_CLASS);
    return report;
  }

  private static async write(tx: Parameters<Parameters<typeof serializable>[0]>[0], studentReportId: string, field: NarrativePart, subjectId: string | undefined, text: string, userId: string) {
    if (field !== NarrativePart.ACCOMPLISHMENTS) {
      await tx.studentReport.update({ where: { id: studentReportId }, data: { [field]: text, version: { increment: 1 }, updated_by_id: userId } });
      return;
    }
    const current = await tx.studentReportSubject.findUnique({ where: { student_report_id_subject_id: { student_report_id: studentReportId, subject_id: subjectId! } }, select: { id: true } });
    if (current) await tx.studentReportSubject.update({ where: { id: current.id }, data: { highlight: text, version: { increment: 1 }, updated_by_id: userId } });
    else await tx.studentReportSubject.create({ data: { student_report_id: studentReportId, subject_id: subjectId!, highlight: text, levels: {}, version: 1, updated_by_id: userId } });
  }
}
