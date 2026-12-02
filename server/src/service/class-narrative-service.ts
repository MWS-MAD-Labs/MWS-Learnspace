import { ClassReportCommand, ClassReportErrorMessage, ClassReportStatus, EDITABLE_STATUSES } from "../constants/class-report";
import { ClassNarrativeErrorMessage, NarrativePart } from "../constants/class-narrative";
import { SCHOOL_TIME_ZONE } from "../constants/attendance";
import { AuthErrorMessage } from "../constants/auth";
import { LIMITS } from "../constants/limits";
import { ResponseError } from "../error/response-error";
import { ClassNarrativeDecision, ClassNarrativeStatus, ClassReportDecision, ClassReportKind } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import type { ClassNarrativeResponse, NarrativeApplyResponse, NarrativeGroupResponse, NarrativeReviewResponse } from "../model/class-narrative-model";
import { Permission } from "../permissions";
import { todayIn } from "../utils/date";
import { serializable } from "../utils/iep-transaction";
import type { DecideNarrativeRequest, SaveNarrativeSubjectRequest, SubmitNarrativeRequest } from "../validation/class-narrative-validation";
import { ClassAccessService } from "./class-access-service";
import { ClassReportDeliveryService } from "./class-report-delivery-service";
import { StudentReportService } from "./student-report-service";

const monthStart = (month: string) => new Date(`${month}-01T00:00:00.000Z`);
const WRITABLE: ClassNarrativeStatus[] = [ClassNarrativeStatus.DRAFT, ClassNarrativeStatus.REVISION_REQUESTED];
const HOMEROOM_PARTS = [NarrativePart.AREAS_OF_GROWTH, NarrativePart.GOALS_NEXT_MONTH, NarrativePart.CLASSROOM_SUPPORT, NarrativePart.PARENTAL_SUPPORT, NarrativePart.CLOSING] as const;
const partMax = (part: NarrativePart) => (part === NarrativePart.CLOSING ? LIMITS.REPORT_CLOSING_MAX : LIMITS.REPORT_TEXT_MAX);
// #N stands for the name of the student.
const named = (text: string, nickName: string) => text.replaceAll("#N", nickName);

type Texts = Partial<Record<NarrativePart, string>>;

// The narrative of a class for a month, written before the reports: each subject writes what it taught and the words for each group of students, an editor
// (the coordinator) checks it, and when it is approved the words are put into the report of every student and the report is scheduled for the guardians.
// The parts written for one student on their own (with a reason) are kept when it is approved again.
export class ClassNarrativeService {
  static async get(classId: string, month: string, principal: AuthPrincipal): Promise<ClassNarrativeResponse> {
    const context = await ClassNarrativeService.open(classId, month, principal);
    const narrative = await prismaClient.classNarrative.findUnique({ where: { class_id_kind_month: { class_id: classId, kind: ClassReportKind.MONTHLY, month: monthStart(month) } }, select: { id: true, status: true, version: true } });
    const stored = narrative
      ? await prismaClient.classNarrativeSubject.findMany({ where: { narrative_id: narrative.id }, select: { subject_id: true, focus: true, version: true } })
      : [];
    const groups = narrative ? await prismaClient.classNarrativeGroup.findMany({ where: { narrative_id: narrative.id }, orderBy: { level: "asc" }, select: { id: true, subject_id: true, level: true, is_rest: true, texts: true } }) : [];
    const members = narrative ? await prismaClient.classNarrativeMember.findMany({ where: { narrative_id: narrative.id }, select: { group_id: true, student_id: true } }) : [];
    const status = narrative?.status ?? null;
    const writable = status === null || WRITABLE.includes(status);
    const permissions = principal.user.permissions;
    const subjects = context.sections.map((section) => {
      const own = stored.find((row) => row.subject_id === section.subject_id);
      return {
        subject_id: section.subject_id,
        subject_name: section.subject_name,
        homeroom_held: section.homeroom_held,
        focus: own?.focus ?? "",
        version: own?.version ?? 0,
        can_write: writable && permissions.includes(Permission.REPORT_WRITE) && (context.writers.get(section.subject_id) ?? []).includes(principal.claims.sub),
        groups: groups
          .filter((group) => group.subject_id === section.subject_id)
          .map((group): NarrativeGroupResponse => ({ level: group.level, is_rest: group.is_rest, student_ids: members.filter((member) => member.group_id === group.id).map((member) => member.student_id), texts: group.texts as Texts })),
      };
    });
    const isHomeroom = context.homeroom.includes(principal.claims.sub) && permissions.includes(Permission.REPORT_WRITE);
    return {
      status,
      version: narrative?.version ?? 0,
      subjects,
      can_submit: writable && narrative !== null && isHomeroom,
      can_decide: status === ClassNarrativeStatus.EDITOR_REVIEW && permissions.includes(Permission.REPORT_MANAGE),
    };
  }

  // What one subject writes: its focus and its groups. Whoever writes the subject may; what was there is replaced, and a stale version is refused.
  static async saveSubject(classId: string, month: string, subjectId: string, request: SaveNarrativeSubjectRequest, principal: AuthPrincipal): Promise<ClassNarrativeResponse> {
    const context = await ClassNarrativeService.open(classId, month, principal);
    const section = context.sections.find((row) => row.subject_id === subjectId);
    if (!section) throw new ResponseError(404, ClassReportErrorMessage.SECTION_NOT_FOUND);
    if (!principal.user.permissions.includes(Permission.REPORT_WRITE) || !(context.writers.get(subjectId) ?? []).includes(principal.claims.sub)) throw new ResponseError(403, ClassReportErrorMessage.NOT_WRITER);
    if (!section.homeroom_held && request.groups.some((group) => Object.keys(group.texts).some((part) => part !== NarrativePart.ACCOMPLISHMENTS))) throw new ResponseError(400, ClassNarrativeErrorMessage.PART_NOT_FOR_SUBJECT);
    const named = request.groups.flatMap((group) => group.student_ids);
    const found = await prismaClient.student.count({ where: { id: { in: named }, class_id: classId, is_active: true } });
    if (found !== named.length) throw new ResponseError(400, ClassNarrativeErrorMessage.UNKNOWN_STUDENT);
    await serializable(async (tx) => {
      const where = { class_id_kind_month: { class_id: classId, kind: ClassReportKind.MONTHLY, month: monthStart(month) } };
      const narrative = (await tx.classNarrative.findUnique({ where, select: { id: true, status: true } })) ?? (await tx.classNarrative.create({ data: { class_id: classId, kind: ClassReportKind.MONTHLY, month: monthStart(month), created_by_id: principal.user.id }, select: { id: true, status: true } }));
      if (!WRITABLE.includes(narrative.status)) throw new ResponseError(409, ClassNarrativeErrorMessage.NOT_EDITABLE);
      const current = await tx.classNarrativeSubject.findUnique({ where: { narrative_id_subject_id: { narrative_id: narrative.id, subject_id: subjectId } }, select: { id: true, version: true } });
      if ((current?.version ?? 0) !== request.expected_version) throw new ResponseError(409, ClassReportErrorMessage.VERSION_CONFLICT);
      if (current) await tx.classNarrativeSubject.update({ where: { id: current.id }, data: { focus: request.focus, version: { increment: 1 }, updated_by_id: principal.user.id } });
      else await tx.classNarrativeSubject.create({ data: { narrative_id: narrative.id, subject_id: subjectId, focus: request.focus, version: 1, updated_by_id: principal.user.id } });
      await tx.classNarrativeGroup.deleteMany({ where: { narrative_id: narrative.id, subject_id: subjectId } });
      for (const group of request.groups) {
        const created = await tx.classNarrativeGroup.create({ data: { narrative_id: narrative.id, subject_id: subjectId, level: group.level, is_rest: group.is_rest, texts: group.texts, updated_by_id: principal.user.id }, select: { id: true } });
        if (group.student_ids.length > 0) await tx.classNarrativeMember.createMany({ data: group.student_ids.map((studentId) => ({ narrative_id: narrative.id, group_id: created.id, subject_id: subjectId, student_id: studentId })) });
      }
    });
    return ClassNarrativeService.get(classId, month, principal);
  }

  // The homeroom teacher sends it to the editor once every subject of the report has its narrative.
  static async submit(classId: string, month: string, request: SubmitNarrativeRequest, principal: AuthPrincipal): Promise<void> {
    const context = await ClassNarrativeService.open(classId, month, principal);
    if (!principal.user.permissions.includes(Permission.REPORT_WRITE) || !context.homeroom.includes(principal.claims.sub)) throw new ResponseError(403, ClassReportErrorMessage.NOT_HOMEROOM);
    await serializable(async (tx) => {
      const narrative = await tx.classNarrative.findUnique({ where: { class_id_kind_month: { class_id: classId, kind: ClassReportKind.MONTHLY, month: monthStart(month) } }, select: { id: true, status: true, version: true } });
      if (!narrative) throw new ResponseError(404, ClassNarrativeErrorMessage.NARRATIVE_NOT_FOUND);
      if (narrative.version !== request.expected_version) throw new ResponseError(409, ClassReportErrorMessage.VERSION_CONFLICT);
      if (!WRITABLE.includes(narrative.status)) throw new ResponseError(409, ClassNarrativeErrorMessage.NOT_EDITABLE);
      const written = new Set((await tx.classNarrativeSubject.findMany({ where: { narrative_id: narrative.id }, select: { subject_id: true } })).map((row) => row.subject_id));
      const writtenFor = context.sections.filter((section) => (context.writers.get(section.subject_id) ?? []).length > 0);
      if (writtenFor.length === 0 || writtenFor.some((section) => !written.has(section.subject_id))) throw new ResponseError(409, ClassNarrativeErrorMessage.NOT_COMPLETE);
      await tx.classNarrative.update({ where: { id: narrative.id }, data: { status: ClassNarrativeStatus.EDITOR_REVIEW, version: { increment: 1 } } });
      await tx.classNarrativeReview.create({ data: { narrative_id: narrative.id, decision: ClassNarrativeDecision.SUBMITTED, narrative_version: narrative.version + 1, actor_id: principal.user.id } });
    });
  }

  // The editor approves it or sends it back with the reason. Approving puts the words into every student's report and schedules the report for the guardians.
  static async decide(classId: string, month: string, request: DecideNarrativeRequest, principal: AuthPrincipal): Promise<NarrativeApplyResponse | null> {
    await ClassAccessService.assertActiveClass(classId);
    await ClassAccessService.assertCanSee(classId, principal);
    if (!principal.user.permissions.includes(Permission.REPORT_MANAGE)) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
    const where = { class_id_kind_month: { class_id: classId, kind: ClassReportKind.MONTHLY, month: monthStart(month) } };
    const narrative = await prismaClient.classNarrative.findUnique({ where, select: { id: true, status: true, version: true } });
    if (!narrative) throw new ResponseError(404, ClassNarrativeErrorMessage.NARRATIVE_NOT_FOUND);
    if (narrative.version !== request.expected_version) throw new ResponseError(409, ClassReportErrorMessage.VERSION_CONFLICT);
    if (narrative.status !== ClassNarrativeStatus.EDITOR_REVIEW) throw new ResponseError(409, ClassNarrativeErrorMessage.NOT_WAITING);
    const approve = request.command === ClassReportCommand.APPROVE;
    let applied: NarrativeApplyResponse | null = null;
    if (approve) {
      const report = await prismaClient.classReport.findUnique({ where: { class_id_kind_month: { class_id: classId, kind: ClassReportKind.MONTHLY, month: monthStart(month) } }, select: { id: true, status: true } });
      if (!report) throw new ResponseError(404, ClassReportErrorMessage.SECTION_NOT_FOUND);
      if (!EDITABLE_STATUSES.includes(report.status)) throw new ResponseError(409, ClassReportErrorMessage.NOT_EDITABLE);
      applied = await ClassNarrativeService.apply(narrative.id, report.id, classId, principal.user.id);
    }
    await serializable(async (tx) => {
      const fresh = await tx.classNarrative.findUniqueOrThrow({ where: { id: narrative.id }, select: { status: true, version: true } });
      if (fresh.status !== ClassNarrativeStatus.EDITOR_REVIEW || fresh.version !== narrative.version) throw new ResponseError(409, ClassReportErrorMessage.VERSION_CONFLICT);
      await tx.classNarrative.update({ where: { id: narrative.id }, data: { status: approve ? ClassNarrativeStatus.APPROVED : ClassNarrativeStatus.REVISION_REQUESTED, version: { increment: 1 } } });
      await tx.classNarrativeReview.create({
        data: { narrative_id: narrative.id, decision: approve ? ClassNarrativeDecision.APPROVED : ClassNarrativeDecision.REVISION_REQUESTED, comment: request.comment, narrative_version: narrative.version + 1, actor_id: principal.user.id },
      });
      if (approve) {
        const report = await tx.classReport.findFirstOrThrow({ where: { class_id: classId, kind: ClassReportKind.MONTHLY, month: monthStart(month) }, select: { id: true, version: true } });
        // The trail of the report names who approved it, as the delivery sends it in that name.
        await tx.classReportReview.create({ data: { report_id: report.id, decision: ClassReportDecision.DIRECTOR_APPROVED, comment: ClassNarrativeErrorMessage.APPROVED_FROM_NARRATIVE, report_version: report.version + 1, actor_id: principal.user.id } });
      }
      if (approve) await tx.classReport.updateMany({ where: { class_id: classId, kind: ClassReportKind.MONTHLY, month: monthStart(month) }, data: { status: ClassReportStatus.APPROVED, version: { increment: 1 }, ...ClassReportDeliveryService.scheduled(month, todayIn(SCHOOL_TIME_ZONE)) } });
    });
    return applied;
  }

  static async reviews(classId: string, month: string, principal: AuthPrincipal): Promise<NarrativeReviewResponse[]> {
    await ClassNarrativeService.open(classId, month, principal);
    const narrative = await prismaClient.classNarrative.findUnique({ where: { class_id_kind_month: { class_id: classId, kind: ClassReportKind.MONTHLY, month: monthStart(month) } }, select: { id: true } });
    if (!narrative) return [];
    const rows = await prismaClient.classNarrativeReview.findMany({ where: { narrative_id: narrative.id }, orderBy: { created_at: "desc" }, select: { decision: true, comment: true, created_at: true, actor: { select: { full_name: true, email: true } } } });
    return rows.map((row) => ({ decision: row.decision, comment: row.comment, actor_name: row.actor.full_name ?? row.actor.email, created_at: row.created_at.toISOString() }));
  }

  // The class must be one the person can see, and it must have a monthly report; the sections, the writers and the homeroom teachers are those of now.
  static async open(classId: string, month: string, principal: AuthPrincipal) {
    await ClassAccessService.assertActiveClass(classId);
    await ClassAccessService.assertCanSee(classId, principal);
    const context = await StudentReportService.open(classId, month, principal);
    const sections = await prismaClient.classReportSubject.findMany({ where: { report_id: context.reportId }, select: { subject_id: true, subject_name: true, subject: { select: { homeroom_held: true, pillar: true } } }, orderBy: { subject_name: "asc" } });
    return { ...context, sections: sections.map((row) => ({ subject_id: row.subject_id, subject_name: row.subject_name, homeroom_held: row.subject.homeroom_held })) };
  }

  // The words of the group each student is in, for each subject, into the report of the student: a student not named takes the group of the rest, and one
  // with neither is left. The parts of the homeroom teacher come from the subjects the homeroom teacher holds. A part written for the student on its own stays.
  private static async apply(narrativeId: string, reportId: string, classId: string, userId: string): Promise<NarrativeApplyResponse> {
    const data = await ClassNarrativeService.load(narrativeId);
    const students = await prismaClient.student.findMany({ where: { class_id: classId, is_active: true }, select: { id: true, nick_name: true } });
    const result: NarrativeApplyResponse = { written: 0, kept: 0, too_long: 0 };
    for (const student of students) {
      const { highlights, home } = ClassNarrativeService.resolve(data, student.nick_name, student.id);
      const done = await ClassNarrativeService.applyStudent(reportId, student.id, highlights, home, userId);
      result.written += done.written;
      result.kept += done.kept;
      result.too_long += done.tooLong;
    }
    return result;
  }

  static async load(narrativeId: string) {
    const subjects = await prismaClient.classNarrativeSubject.findMany({ where: { narrative_id: narrativeId }, select: { subject_id: true, subject: { select: { homeroom_held: true } } } });
    const groups = await prismaClient.classNarrativeGroup.findMany({ where: { narrative_id: narrativeId }, select: { id: true, subject_id: true, is_rest: true, texts: true } });
    const members = await prismaClient.classNarrativeMember.findMany({ where: { narrative_id: narrativeId }, select: { group_id: true, student_id: true, subject_id: true } });
    return { subjects, groups, members };
  }

  // The texts a student is to have: the highlight of each subject, and the parts of the homeroom teacher from the first subject that holds them.
  static resolve(data: Awaited<ReturnType<typeof ClassNarrativeService.load>>, nickName: string, studentId: string) {
    const highlights = new Map<string, string>();
    const home: Partial<Record<(typeof HOMEROOM_PARTS)[number], string>> = {};
    for (const subject of data.subjects) {
      const own = data.members.find((member) => member.subject_id === subject.subject_id && member.student_id === studentId);
      const group = own ? data.groups.find((row) => row.id === own.group_id) : data.groups.find((row) => row.subject_id === subject.subject_id && row.is_rest);
      if (!group) continue;
      const texts = group.texts as Texts;
      const accomplishments = texts[NarrativePart.ACCOMPLISHMENTS];
      if (accomplishments) highlights.set(subject.subject_id, named(accomplishments, nickName));
      if (subject.subject.homeroom_held) for (const part of HOMEROOM_PARTS) if (texts[part] && home[part] === undefined) home[part] = named(texts[part]!, nickName);
    }
    return { highlights, home };
  }

  private static async applyStudent(reportId: string, studentId: string, highlights: Map<string, string>, home: Partial<Record<(typeof HOMEROOM_PARTS)[number], string>>, userId: string) {
    return serializable(async (tx) => {
      const found = await tx.studentReport.findUnique({ where: { report_id_student_id: { report_id: reportId, student_id: studentId } }, select: { id: true } });
      const row = found ?? (await tx.studentReport.create({ data: { report_id: reportId, student_id: studentId, version: 0 }, select: { id: true } }));
      const custom = await tx.classReportCustomEdit.findMany({ where: { student_report_id: row.id }, select: { subject_key: true, field: true } });
      const kept = (subjectKey: string, part: NarrativePart) => custom.some((edit) => edit.subject_key === subjectKey && edit.field === part);
      const out = { written: 0, kept: 0, tooLong: 0 };
      const own: Record<string, string> = {};
      for (const part of HOMEROOM_PARTS) {
        const text = home[part];
        if (text === undefined) continue;
        if (kept("", part)) out.kept += 1;
        else if (text.length > partMax(part)) out.tooLong += 1;
        else {
          own[part] = text;
          out.written += 1;
        }
      }
      if (Object.keys(own).length > 0) await tx.studentReport.update({ where: { id: row.id }, data: { ...own, version: { increment: 1 }, updated_by_id: userId } });
      for (const [subjectId, text] of highlights) {
        if (kept(subjectId, NarrativePart.ACCOMPLISHMENTS)) out.kept += 1;
        else if (text.length > LIMITS.REPORT_TEXT_MAX) out.tooLong += 1;
        else {
          const current = await tx.studentReportSubject.findUnique({ where: { student_report_id_subject_id: { student_report_id: row.id, subject_id: subjectId } }, select: { id: true } });
          if (current) await tx.studentReportSubject.update({ where: { id: current.id }, data: { highlight: text, version: { increment: 1 }, updated_by_id: userId } });
          else await tx.studentReportSubject.create({ data: { student_report_id: row.id, subject_id: subjectId, highlight: text, levels: {}, version: 1, updated_by_id: userId } });
          out.written += 1;
        }
      }
      return out;
    });
  }
}
