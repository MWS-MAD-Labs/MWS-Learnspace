import { ClassNarrativeStatus, ClassReportDeliveryState } from "../generated/prisma/client";
import { ClassReportErrorMessage, EDITABLE_STATUSES, type PeriodKind } from "../constants/class-report";
import { ClassNarrativeErrorMessage, NarrativePart } from "../constants/class-narrative";
import { ResponseError } from "../error/response-error";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import type { CustomEditResponse } from "../model/class-narrative-model";
import type { StudentReportResponse } from "../model/class-report-model";
import type { MidStudentReportResponse } from "../model/mid-semester-report-model";
import { Permission } from "../permissions";
import { serializable } from "../utils/iep-transaction";
import type { EditNarrativePartRequest, ResetNarrativePartRequest } from "../validation/class-narrative-validation";
import { ClassNarrativeService, isPeriod, type NarrativeContext, type NarrativeTarget } from "./class-narrative-service";
import { MidSemesterReportService } from "./mid-semester-report-service";
import { StudentReportService } from "./student-report-service";

const subjectKey = (subjectId: string | undefined) => subjectId ?? "";
type Tx = Parameters<Parameters<typeof serializable>[0]>[0];
const EMPTY_TEXTS = { accomplishments: "", areas_of_growth: "", classroom_support: "", parental_support: "", closing: "" };

// A part of the report of one student written on its own, with the narrative of the class: it needs a reason, it is reviewed with the narrative, and approving the narrative keeps it.
export class ClassNarrativeEditService {
  static async edit(target: NarrativeTarget, studentId: string, request: EditNarrativePartRequest, principal: AuthPrincipal): Promise<StudentReportResponse | MidStudentReportResponse> {
    const context = await ClassNarrativeEditService.openFor(target, studentId, request.field, request.subject_id, principal, "write");
    await serializable(async (tx) => {
      const row = (await tx.studentReport.findUnique({ where: { report_id_student_id: { report_id: context.reportId, student_id: studentId } }, select: { id: true } })) ?? (await tx.studentReport.create({ data: { report_id: context.reportId, student_id: studentId, version: 0 }, select: { id: true } }));
      await ClassNarrativeEditService.write(tx, context, row.id, request.field, request.subject_id, request.text, principal.user.id);
      await tx.classReportCustomEdit.upsert({
        where: { student_report_id_subject_key_field: { student_report_id: row.id, subject_key: subjectKey(request.subject_id), field: request.field } },
        create: { student_report_id: row.id, subject_key: subjectKey(request.subject_id), field: request.field, reason: request.reason, edited_by_id: principal.user.id },
        update: { reason: request.reason, edited_by_id: principal.user.id },
      });
    });
    return ClassNarrativeEditService.studentOf(context, studentId, principal);
  }

  // Back to the words of the narrative: the writer of the part, or the editor, may.
  static async reset(target: NarrativeTarget, studentId: string, request: ResetNarrativePartRequest, principal: AuthPrincipal): Promise<StudentReportResponse | MidStudentReportResponse> {
    const context = await ClassNarrativeEditService.openFor(target, studentId, request.field, request.subject_id, principal, "reset");
    // With no narrative saved yet there are no words to go back to: the part goes back to empty.
    const narrative = await prismaClient.classNarrative.findUnique({ where: ClassNarrativeService.where(context), select: { id: true } });
    let text: string | undefined = "";
    if (narrative) {
      const resolved = ClassNarrativeService.resolve(await ClassNarrativeService.load(narrative.id), studentId, await ClassNarrativeService.valuesOf(studentId, context.period));
      text = isPeriod(context.kind) ? resolved.perSubject.get(request.subject_id!)?.[request.field] : resolved.summary[request.field];
    }
    await serializable(async (tx) => {
      const row = await tx.studentReport.findUnique({ where: { report_id_student_id: { report_id: context.reportId, student_id: studentId } }, select: { id: true } });
      const edit = row ? await tx.classReportCustomEdit.findUnique({ where: { student_report_id_subject_key_field: { student_report_id: row.id, subject_key: subjectKey(request.subject_id), field: request.field } }, select: { id: true } }) : null;
      if (!row || !edit) throw new ResponseError(404, ClassNarrativeErrorMessage.EDIT_NOT_FOUND);
      if (text !== undefined) await ClassNarrativeEditService.write(tx, context, row.id, request.field, request.subject_id, text, principal.user.id);
      await tx.classReportCustomEdit.delete({ where: { id: edit.id } });
    });
    return ClassNarrativeEditService.studentOf(context, studentId, principal);
  }

  // Every part written for a student on its own in this narrative, oldest first: the editor reads them with the narrative.
  static async list(target: NarrativeTarget, principal: AuthPrincipal): Promise<CustomEditResponse[]> {
    const context = await ClassNarrativeService.context(target, principal);
    const rows = await prismaClient.classReportCustomEdit.findMany({
      where: { student_report: { report_id: context.reportId } },
      orderBy: [{ created_at: "asc" }, { id: "asc" }],
      select: { id: true, student_report_id: true, subject_key: true, field: true, reason: true, created_at: true, edited_by: { select: { full_name: true, email: true } }, student_report: { select: { student: { select: { id: true, full_name: true } } } } },
    });
    const names = new Map((await prismaClient.subject.findMany({ where: { id: { in: rows.map((row) => row.subject_key).filter((key) => key !== "") } }, select: { id: true, name: true } })).map((row) => [row.id, row.name]));
    // The words now in the report of each student, read with one query: a monthly part is a column of the report, a Mid Semester or Semester text is in its activity.
    const reportIds = [...new Set(rows.map((row) => row.student_report_id))];
    const texts = new Map<string, string>();
    if (isPeriod(context.kind)) {
      const subjects = await prismaClient.studentReportSubject.findMany({ where: { student_report_id: { in: reportIds }, subject_id: { in: rows.map((row) => row.subject_key).filter((key) => key !== "") } }, select: { student_report_id: true, subject_id: true, texts: true } });
      for (const row of subjects) for (const [field, value] of Object.entries((row.texts ?? {}) as Record<string, string>)) texts.set(`${row.student_report_id}:${row.subject_id}:${field}`, value);
    } else {
      const reports = await prismaClient.studentReport.findMany({ where: { id: { in: reportIds } }, select: { id: true, highlights: true, areas_of_growth: true, goals_next_month: true, classroom_support: true, parental_support: true, closing: true } });
      for (const row of reports) for (const field of Object.values(NarrativePart)) if (field in row) texts.set(`${row.id}::${field}`, String((row as Record<string, unknown>)[field] ?? ""));
    }
    return rows.map((row) => ({ id: row.id, student: row.student_report.student, text: texts.get(`${row.student_report_id}:${row.subject_key}:${row.field}`) ?? "", subject_name: row.subject_key === "" ? null : (names.get(row.subject_key) ?? null), field: row.field, reason: row.reason, edited_by_name: row.edited_by.full_name ?? row.edited_by.email, created_at: row.created_at.toISOString() }));
  }

  private static studentOf(context: NarrativeContext, studentId: string, principal: AuthPrincipal): Promise<StudentReportResponse | MidStudentReportResponse> {
    return isPeriod(context.kind)
      ? MidSemesterReportService.student(context.kind as PeriodKind, context.classId, context.semesterId!, studentId, principal)
      : StudentReportService.get(context.classId, `${context.monthKey.toISOString().slice(0, 7)}`, studentId, principal);
  }

  // The report must be approved from the narrative and not yet sent; the person writes this part (or, to reset, is the editor). A monthly part is the
  // homeroom teacher's and names no subject; a Mid Semester or Semester text always names its activity, and has no goals for next month.
  private static async openFor(target: NarrativeTarget, studentId: string, field: NarrativePart, subjectId: string | undefined, principal: AuthPrincipal, action: "write" | "reset") {
    const context = await ClassNarrativeService.context(target, principal);
    const period = isPeriod(context.kind);
    // A monthly part never names a subject: the highlights and the parts of the homeroom teacher are one text for the student.
    if (period ? subjectId === undefined || field === NarrativePart.GOALS_NEXT_MONTH || field === NarrativePart.HIGHLIGHTS : subjectId !== undefined || field === NarrativePart.ACCOMPLISHMENTS) throw new ResponseError(400, ClassReportErrorMessage.FILL_SUBJECT_MISMATCH);
    const report = await prismaClient.classReport.findUniqueOrThrow({ where: { id: context.reportId }, select: { status: true, delivery_state: true } });
    // A part is written with the narrative of the class and is reviewed with it: while the narrative is a draft or sent back, not with the editor and not once approved.
    const narrative = await prismaClient.classNarrative.findUnique({ where: ClassNarrativeService.where(context), select: { status: true } });
    const open = narrative === null || narrative.status === ClassNarrativeStatus.DRAFT || narrative.status === ClassNarrativeStatus.REVISION_REQUESTED;
    if (!open || !EDITABLE_STATUSES.includes(report.status)) throw new ResponseError(409, ClassNarrativeErrorMessage.NOT_EDITABLE_NOW);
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
    await tx.studentReport.update({ where: { id: studentReportId }, data: { [field]: text, version: { increment: 1 }, updated_by_id: userId } });
  }
}
