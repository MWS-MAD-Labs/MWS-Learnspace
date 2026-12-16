import { ReportMonthService } from "./report-month-service";
import { byPillarThenName, ClassReportErrorMessage, EDITABLE_STATUSES, ReportSubjectSource } from "../constants/class-report";
import { ClassNarrativeLock } from "./class-narrative-lock";
import { ResponseError } from "../error/response-error";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import type { ClassReportResponse, ClassReportSectionResponse, ReportObjective } from "../model/class-report-model";
import { Permission } from "../permissions";
import { formatIsoDate, parseIsoDate } from "../utils/date";
import { serializable } from "../utils/iep-transaction";
import type { SaveReportSubjectRequest } from "../validation/class-report-validation";
import { ClassAccessService } from "./class-access-service";
import { ClassReportDeliveryService } from "./class-report-delivery-service";
import { ClassReportReviewService } from "./class-report-review-service";
import { ClassSubjectService } from "./class-subject-service";
import { SubjectScaleService } from "./subject-scale-service";

const monthStart = (month: string) => parseIsoDate(`${month}-01`);

// The monthly report of a class: what each subject taught and aimed at in the month. The subjects are those of the class, and each is written by its
// teacher of the class, or by the homeroom teacher when it has none.
export class ClassReportService {
  // The report of the month, made the first time it is asked for with a section for each subject of the class, and a section added for a subject
  // that came into the class since. Anyone who may see the class reads it.
  static async get(classId: string, month: string, principal: AuthPrincipal): Promise<ClassReportResponse> {
    await ClassReportService.ensure(classId, month, principal);
    return ClassReportService.read(classId, month, principal);
  }

  // Makes the report of the month when there is none, and adds a section for each subject that has none: the narrative of a month needs it too.
  static async ensure(classId: string, month: string, principal: AuthPrincipal): Promise<void> {
    await ClassAccessService.assertActiveClass(classId);
    await ClassAccessService.assertCanSee(classId, principal);
    const subjects = await ClassSubjectService.forClass(classId, principal);
    const first = monthStart(month);
    // The month of a Mid Semester or Semester report has no monthly one; one made before this rule still opens.
    const existing = await prismaClient.classReport.findUnique({ where: { class_id_kind_month: { kind: "MONTHLY", class_id: classId, month: first } }, select: { id: true } });
    if (!existing && (await ReportMonthService.periodOfClass(classId, month))) throw new ResponseError(409, ClassReportErrorMessage.PERIOD_MONTH);
    await serializable(async (tx) => {
      const found = await tx.classReport.findUnique({ where: { class_id_kind_month: { kind: "MONTHLY", class_id: classId, month: first } }, select: { id: true } });
      const report = found ?? (await tx.classReport.create({ data: { class_id: classId, month: first, created_by_id: principal.user.id }, select: { id: true } }));
      const have = new Set((await tx.classReportSubject.findMany({ where: { report_id: report.id }, select: { subject_id: true } })).map((row) => row.subject_id));
      const missing = subjects.filter((row) => !have.has(row.subject.id));
      if (missing.length > 0) await tx.classReportSubject.createMany({ data: missing.map((row) => ({ report_id: report.id, subject_id: row.subject.id, subject_name: row.subject.name, scale: row.scale })) });
    });
  }

  // What one subject says of the month for the class, written by the teacher of the subject in the class while the report is a draft.
  static async saveSubject(classId: string, month: string, subjectId: string, request: SaveReportSubjectRequest, principal: AuthPrincipal): Promise<ClassReportResponse> {
    await ClassAccessService.assertActiveClass(classId);
    await ClassAccessService.assertCanSee(classId, principal);
    const writers = (await ClassSubjectService.forClass(classId, principal)).find((row) => row.subject.id === subjectId)?.writers ?? [];
    if (!principal.user.permissions.includes(Permission.REPORT_WRITE) || !writers.some((writer) => writer.person_id === principal.claims.sub)) throw new ResponseError(403, ClassReportErrorMessage.NOT_WRITER);
    await serializable(async (tx) => {
      const report = await tx.classReport.findUnique({ where: { class_id_kind_month: { kind: "MONTHLY", class_id: classId, month: monthStart(month) } }, select: { id: true, status: true } });
      if (!report) throw new ResponseError(404, ClassReportErrorMessage.SECTION_NOT_FOUND);
      if (!EDITABLE_STATUSES.includes(report.status)) throw new ResponseError(409, ClassReportErrorMessage.NOT_EDITABLE);
      const section = await tx.classReportSubject.findUnique({ where: { report_id_subject_id: { report_id: report.id, subject_id: subjectId } }, select: { id: true, version: true, objectives: true, focus: true } });
      if (!section) throw new ResponseError(404, ClassReportErrorMessage.SECTION_NOT_FOUND);
      if (section.version !== request.expected_version) throw new ResponseError(409, ClassReportErrorMessage.VERSION_CONFLICT);
      const locked = await ClassNarrativeLock.subjectLocked(tx, report.id, subjectId);
      if (locked) {
        ClassNarrativeLock.assertSame({ focus: section.focus }, { focus: request.focus }, ["focus"]);
        ClassNarrativeLock.assertObjectives(section.objectives as unknown as ReportObjective[], request.objectives);
      }
      // An id the section does not hold yet is a new objective that the client gave its id, so its level can be marked at once; an id is used once.
      const given = request.objectives.flatMap((objective) => (objective.id === undefined ? [] : [objective.id]));
      if (new Set(given).size !== given.length) throw new ResponseError(400, ClassReportErrorMessage.OBJECTIVE_REPEATED);
      const objectives: ReportObjective[] = locked ? (section.objectives as unknown as ReportObjective[]) : request.objectives.map((objective) => ({ id: objective.id ?? crypto.randomUUID(), text: objective.text }));
      await tx.classReportSubject.update({ where: { id: section.id }, data: { focus: request.focus, objectives, version: { increment: 1 }, updated_by_id: principal.user.id } });
    });
    return ClassReportService.read(classId, month, principal);
  }

  private static async read(classId: string, month: string, principal: AuthPrincipal): Promise<ClassReportResponse> {
    const report = await prismaClient.classReport.findUniqueOrThrow({
      where: { class_id_kind_month: { kind: "MONTHLY", class_id: classId, month: monthStart(month) } },
      select: { id: true, status: true, version: true, month: true, focus_general: true, delivery_state: true, send_on: true, delivery_note: true, class: { select: { id: true, name: true } } },
    });
    const sections = await prismaClient.classReportSubject.findMany({ where: { report_id: report.id }, select: { subject_id: true, subject_name: true, scale: true, focus: true, objectives: true, version: true, subject: { select: { pillar: true, homeroom_held: true } } } });
    const live = new Map((await ClassSubjectService.forClass(classId, principal)).map((row) => [row.subject.id, row]));
    const names = await SubjectScaleService.forReport(classId, "MONTHLY", report.month);
    const writes = principal.user.permissions.includes(Permission.REPORT_WRITE) && EDITABLE_STATUSES.includes(report.status);
    const subjects = sections
      .map((section): ClassReportSectionResponse => {
        const row = live.get(section.subject_id);
        const writers = row?.writers ?? [];
        return {
          subject: { id: section.subject_id, name: section.subject_name, pillar: section.subject.pillar },
          homeroom_held: section.subject.homeroom_held,
          scale: section.scale,
          level_names: names[section.scale],
          focus: section.focus,
          objectives: section.objectives as unknown as ReportObjective[],
          version: section.version,
          source: row?.source ?? ReportSubjectSource.HOMEROOM,
          writers,
          can_write: writes && writers.some((writer) => writer.person_id === principal.claims.sub),
        };
      })
      .sort((a, b) => byPillarThenName({ name: a.subject.name, pillar: a.subject.pillar }, { name: b.subject.name, pillar: b.subject.pillar }));
    const permissions = principal.user.permissions;
    const editable = EDITABLE_STATUSES.includes(report.status);
    // Only a report still being written has anything left to finish; the others are with the reviewers or done.
    const readiness = editable ? await ClassReportReviewService.readiness(classId, month, principal) : { ready: false, notReady: 0 };
    const homeroom = editable && permissions.includes(Permission.REPORT_WRITE) && (await ClassReportReviewService.isHomeroom(classId, principal));
    const { delivery, canResend } = await ClassReportDeliveryService.responseOf(report, classId, principal);
    return {
      id: report.id,
      class: report.class,
      month: formatIsoDate(report.month).slice(0, 7),
      status: report.status,
      version: report.version,
      focus_general: report.focus_general,
      subjects,
      can_send: homeroom,
      can_submit: homeroom && readiness.ready,
      can_review: ClassReportReviewService.canReview(report.status, permissions),
      not_ready_students: readiness.notReady,
      reviews: await ClassReportReviewService.reviews(report.id),
      delivery,
      can_resend: canResend,
    };
  }
}
