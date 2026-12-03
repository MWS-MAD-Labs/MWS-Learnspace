import { ClassNarrativeDecision, ClassReportDeliveryState } from "../generated/prisma/client";
import { ClassReportErrorMessage, ClassReportStatus, type PeriodKind } from "../constants/class-report";
import { ClassNarrativeErrorMessage, NarrativePart } from "../constants/class-narrative";
import { AuthErrorMessage } from "../constants/auth";
import { ResponseError } from "../error/response-error";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import type { CustomEditResponse } from "../model/class-narrative-model";
import type { StudentReportResponse } from "../model/class-report-model";
import type { MidStudentReportResponse } from "../model/mid-semester-report-model";
import { Permission } from "../permissions";
import { serializable } from "../utils/iep-transaction";
import type { EditNarrativePartRequest, ResetNarrativePartRequest, ReviewCustomEditsRequest, ReviseCustomEditsRequest } from "../validation/class-narrative-validation";
import { ClassNarrativeService, isPeriod, type NarrativeContext, type NarrativeTarget } from "./class-narrative-service";
import { env } from "../lib/env";
import { sendMail } from "../lib/mailer";
import { editSentBackMail, type SentBackPart } from "./staff-mail";
import { MidSemesterReportService } from "./mid-semester-report-service";
import { StudentReportService } from "./student-report-service";

const subjectKey = (subjectId: string | undefined) => subjectId ?? "";
type Tx = Parameters<Parameters<typeof serializable>[0]>[0];
const EMPTY_TEXTS = { accomplishments: "", areas_of_growth: "", classroom_support: "", parental_support: "", closing: "" };

// A part of the report of one student written on its own once the narrative is approved: it needs a reason, it stays when the narrative is approved
// again, and the report is held back from the guardians until the editor has looked at it.
export class ClassNarrativeEditService {
  static async edit(target: NarrativeTarget, studentId: string, request: EditNarrativePartRequest, principal: AuthPrincipal): Promise<StudentReportResponse | MidStudentReportResponse> {
    const context = await ClassNarrativeEditService.openFor(target, studentId, request.field, request.subject_id, principal, "write");
    await serializable(async (tx) => {
      const row = (await tx.studentReport.findUnique({ where: { report_id_student_id: { report_id: context.reportId, student_id: studentId } }, select: { id: true } })) ?? (await tx.studentReport.create({ data: { report_id: context.reportId, student_id: studentId, version: 0 }, select: { id: true } }));
      await ClassNarrativeEditService.write(tx, context, row.id, request.field, request.subject_id, request.text, principal.user.id);
      await tx.classReportCustomEdit.upsert({
        where: { student_report_id_subject_key_field: { student_report_id: row.id, subject_key: subjectKey(request.subject_id), field: request.field } },
        create: { student_report_id: row.id, subject_key: subjectKey(request.subject_id), field: request.field, reason: request.reason, edited_by_id: principal.user.id },
        update: { reason: request.reason, edited_by_id: principal.user.id, reviewed_at: null, reviewed_by_id: null },
      });
    });
    return ClassNarrativeEditService.studentOf(context, studentId, principal);
  }

  // Back to the words of the narrative: the writer of the part, or the editor, may.
  static async reset(target: NarrativeTarget, studentId: string, request: ResetNarrativePartRequest, principal: AuthPrincipal): Promise<StudentReportResponse | MidStudentReportResponse> {
    const context = await ClassNarrativeEditService.openFor(target, studentId, request.field, request.subject_id, principal, "reset");
    const narrative = await prismaClient.classNarrative.findUnique({ where: ClassNarrativeService.where(context), select: { id: true } });
    if (!narrative) throw new ResponseError(404, ClassNarrativeErrorMessage.NARRATIVE_NOT_FOUND);
    const resolved = ClassNarrativeService.resolve(await ClassNarrativeService.load(narrative.id), studentId, await ClassNarrativeService.valuesOf(studentId, context.period));
    const text = isPeriod(context.kind)
      ? resolved.perSubject.get(request.subject_id!)?.[request.field]
      : request.field === NarrativePart.ACCOMPLISHMENTS
        ? resolved.highlights.get(request.subject_id!)
        : resolved.home[request.field as keyof typeof resolved.home];
    await serializable(async (tx) => {
      const row = await tx.studentReport.findUnique({ where: { report_id_student_id: { report_id: context.reportId, student_id: studentId } }, select: { id: true } });
      const edit = row ? await tx.classReportCustomEdit.findUnique({ where: { student_report_id_subject_key_field: { student_report_id: row.id, subject_key: subjectKey(request.subject_id), field: request.field } }, select: { id: true } }) : null;
      if (!row || !edit) throw new ResponseError(404, ClassNarrativeErrorMessage.EDIT_NOT_FOUND);
      if (text !== undefined) await ClassNarrativeEditService.write(tx, context, row.id, request.field, request.subject_id, text, principal.user.id);
      await tx.classReportCustomEdit.delete({ where: { id: edit.id } });
    });
    return ClassNarrativeEditService.studentOf(context, studentId, principal);
  }

  // The parts written for students that the editor has not yet looked at, oldest first.
  static async pending(target: NarrativeTarget, principal: AuthPrincipal): Promise<CustomEditResponse[]> {
    const context = await ClassNarrativeService.context(target, principal);
    const rows = await prismaClient.classReportCustomEdit.findMany({
      where: { reviewed_at: null, student_report: { report_id: context.reportId } },
      orderBy: [{ created_at: "asc" }, { id: "asc" }],
      select: { id: true, subject_key: true, field: true, reason: true, created_at: true, edited_by: { select: { full_name: true, email: true } }, student_report: { select: { student: { select: { id: true, full_name: true } } } } },
    });
    const names = new Map((await prismaClient.subject.findMany({ where: { id: { in: rows.map((row) => row.subject_key).filter((key) => key !== "") } }, select: { id: true, name: true } })).map((row) => [row.id, row.name]));
    return rows.map((row) => ({ id: row.id, student: row.student_report.student, subject_name: row.subject_key === "" ? null : (names.get(row.subject_key) ?? null), field: row.field, reason: row.reason, edited_by_name: row.edited_by.full_name ?? row.edited_by.email, created_at: row.created_at.toISOString() }));
  }

  // The editor has looked at these; once none is left the report goes to the guardians on its day.
  static async review(target: NarrativeTarget, request: ReviewCustomEditsRequest, principal: AuthPrincipal): Promise<number> {
    const context = await ClassNarrativeService.context(target, principal);
    if (!principal.user.permissions.includes(Permission.REPORT_MANAGE)) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
    const done = await prismaClient.classReportCustomEdit.updateMany({ where: { id: { in: request.ids }, reviewed_at: null, student_report: { report_id: context.reportId } }, data: { reviewed_at: new Date(), reviewed_by_id: principal.user.id } });
    return done.count;
  }

  // The editor sends parts back: each returns to the words of the narrative and the trail of the narrative keeps who, which and why.
  static async reviseEdits(target: NarrativeTarget, request: ReviseCustomEditsRequest, principal: AuthPrincipal): Promise<number> {
    const context = await ClassNarrativeService.context(target, principal);
    if (!principal.user.permissions.includes(Permission.REPORT_MANAGE)) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
    const rows = await prismaClient.classReportCustomEdit.findMany({
      where: { id: { in: request.ids }, reviewed_at: null, student_report: { report_id: context.reportId } },
      select: { subject_key: true, field: true, edited_by: { select: { email: true } }, student_report: { select: { student_id: true, student: { select: { full_name: true } } } } },
    });
    if (rows.length === 0) throw new ResponseError(404, ClassNarrativeErrorMessage.EDIT_NOT_FOUND);
    const names = new Map((await prismaClient.subject.findMany({ where: { id: { in: rows.map((row) => row.subject_key).filter((key) => key !== "") } }, select: { id: true, name: true } })).map((row) => [row.id, row.name]));
    const narrative = await prismaClient.classNarrative.findUnique({ where: ClassNarrativeService.where(context), select: { id: true, version: true } });
    if (!narrative) throw new ResponseError(404, ClassNarrativeErrorMessage.NARRATIVE_NOT_FOUND);
    for (const row of rows) {
      await ClassNarrativeEditService.reset(target, row.student_report.student_id, { field: row.field as NarrativePart, ...(row.subject_key !== "" ? { subject_id: row.subject_key } : {}) }, principal);
      const where = [row.student_report.student.full_name, names.get(row.subject_key), row.field.replace(/_/g, " ")].filter(Boolean).join(", ");
      await prismaClient.classNarrativeReview.create({ data: { narrative_id: narrative.id, decision: ClassNarrativeDecision.EDIT_REVISION_REQUESTED, comment: `${where}: ${request.comment}`, narrative_version: narrative.version, actor_id: principal.user.id } });
    }
    await ClassNarrativeEditService.tellWriters(target, rows.map((row) => ({ email: row.edited_by.email, student: row.student_report.student.full_name, part: [names.get(row.subject_key), row.field.replace(/_/g, " ")].filter(Boolean).join(", ") })), request.comment, principal);
    return rows.length;
  }

  // One mail for each writer whose parts were sent back. A mail that cannot be sent never undoes the decision.
  private static async tellWriters(target: NarrativeTarget, items: { email: string; student: string; part: string }[], comment: string, principal: AuthPrincipal) {
    const byWriter = new Map<string, SentBackPart[]>();
    for (const item of items) byWriter.set(item.email, [...(byWriter.get(item.email) ?? []), { student: item.student, part: item.part }]);
    const editor = principal.user.full_name ?? principal.user.email;
    const appUrl = `${env.APP_BASE_URL}/classes/${target.classId}/narrative`;
    await Promise.allSettled([...byWriter].map(([to, parts]) => sendMail(editSentBackMail({ to, editor, comment, parts, appUrl }))));
  }

  private static studentOf(context: NarrativeContext, studentId: string, principal: AuthPrincipal): Promise<StudentReportResponse | MidStudentReportResponse> {
    return isPeriod(context.kind)
      ? MidSemesterReportService.student(context.kind as PeriodKind, context.classId, context.semesterId!, studentId, principal)
      : StudentReportService.get(context.classId, `${context.monthKey.toISOString().slice(0, 7)}`, studentId, principal);
  }

  // The report must be approved from the narrative and not yet sent; the person writes this part (or, to reset, is the editor). A monthly highlight names its
  // subject and a part of the homeroom teacher does not; a Mid Semester or Semester text always names its activity, and has no goals for next month.
  private static async openFor(target: NarrativeTarget, studentId: string, field: NarrativePart, subjectId: string | undefined, principal: AuthPrincipal, action: "write" | "reset") {
    const context = await ClassNarrativeService.context(target, principal);
    const period = isPeriod(context.kind);
    if (period ? subjectId === undefined || field === NarrativePart.GOALS_NEXT_MONTH : (field === NarrativePart.ACCOMPLISHMENTS) !== (subjectId !== undefined)) throw new ResponseError(400, ClassReportErrorMessage.FILL_SUBJECT_MISMATCH);
    const report = await prismaClient.classReport.findUniqueOrThrow({ where: { id: context.reportId }, select: { status: true, delivery_state: true } });
    if (report.status !== ClassReportStatus.APPROVED) throw new ResponseError(409, ClassNarrativeErrorMessage.NOT_APPROVED_YET);
    if (report.delivery_state === ClassReportDeliveryState.SENT) throw new ResponseError(409, ClassNarrativeErrorMessage.ALREADY_SENT);
    const permissions = principal.user.permissions;
    const writes = permissions.includes(Permission.REPORT_WRITE) && (subjectId !== undefined ? (context.writers.get(subjectId) ?? []).includes(principal.claims.sub) : context.homeroom.includes(principal.claims.sub));
    if (!writes && !(action === "reset" && permissions.includes(Permission.REPORT_MANAGE))) throw new ResponseError(403, ClassNarrativeErrorMessage.NOT_PART_WRITER);
    if (subjectId !== undefined && !context.writers.has(subjectId)) throw new ResponseError(404, ClassReportErrorMessage.SECTION_NOT_FOUND);
    const student = await prismaClient.student.count({ where: { id: studentId, class_id: context.classId, is_active: true } });
    if (student === 0) throw new ResponseError(404, ClassReportErrorMessage.STUDENT_NOT_IN_CLASS);
    return context;
  }

  private static async write(tx: Tx, context: NarrativeContext, studentReportId: string, field: NarrativePart, subjectId: string | undefined, text: string, userId: string) {
    if (isPeriod(context.kind)) {
      const current = await tx.studentReportSubject.findUnique({ where: { student_report_id_subject_id: { student_report_id: studentReportId, subject_id: subjectId! } }, select: { id: true, texts: true } });
      const texts = { ...EMPTY_TEXTS, ...((current?.texts ?? {}) as Record<string, string>), [field]: text };
      if (current) await tx.studentReportSubject.update({ where: { id: current.id }, data: { texts, version: { increment: 1 }, updated_by_id: userId } });
      else await tx.studentReportSubject.create({ data: { student_report_id: studentReportId, subject_id: subjectId!, texts, version: 1, updated_by_id: userId } });
      return;
    }
    if (field !== NarrativePart.ACCOMPLISHMENTS) {
      await tx.studentReport.update({ where: { id: studentReportId }, data: { [field]: text, version: { increment: 1 }, updated_by_id: userId } });
      return;
    }
    const current = await tx.studentReportSubject.findUnique({ where: { student_report_id_subject_id: { student_report_id: studentReportId, subject_id: subjectId! } }, select: { id: true } });
    if (current) await tx.studentReportSubject.update({ where: { id: current.id }, data: { highlight: text, version: { increment: 1 }, updated_by_id: userId } });
    else await tx.studentReportSubject.create({ data: { student_report_id: studentReportId, subject_id: subjectId!, highlight: text, levels: {}, version: 1, updated_by_id: userId } });
  }
}
