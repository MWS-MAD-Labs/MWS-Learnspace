import { byPillarThenName, ClassReportErrorMessage, EDITABLE_STATUSES, ReportProgress } from "../constants/class-report";
import { ResponseError } from "../error/response-error";
import { ReportPillar, TeacherRole } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import type { ReportObjective, ReportOverviewResponse, StudentReportResponse, StudentReportSubjectResponse } from "../model/class-report-model";
import { Permission } from "../permissions";
import { serializable } from "../utils/iep-transaction";
import type { SaveStudentReportRequest, SaveStudentSubjectRequest } from "../validation/class-report-validation";
import { MonthlyFillField, ReportFillSkip } from "../constants/class-report-fill";
import { LIMITS } from "../constants/limits";
import type { ReportFillResponse } from "../model/class-report-fill-model";
import { FillTally, groupBy } from "../utils/report-fill";
import type { MonthlyFillRequest } from "../validation/class-report-fill-validation";
import { reportPeople, reportSheetMeta } from "./iep-report-query";
import { ClassSubjectService } from "./class-subject-service";

const monthStart = (month: string) => new Date(`${month}-01T00:00:00.000Z`);
const HOMEROOM_TEXTS = ["areas_of_growth", "goals_next_month", "classroom_support", "parental_support", "closing"] as const;

// What is said of each student in the monthly report of a class: by the teacher of each subject (highlight and levels), and by the homeroom teacher.
export class StudentReportService {
  static async get(classId: string, month: string, studentId: string, principal: AuthPrincipal): Promise<StudentReportResponse> {
    const context = await StudentReportService.open(classId, month, principal);
    const student = await StudentReportService.studentOf(classId, studentId);
    return StudentReportService.read(context, student, principal);
  }

  // The highlight and the levels of one student for one subject, by the teacher of the subject while the report is a draft.
  static async saveSubject(classId: string, month: string, studentId: string, subjectId: string, request: SaveStudentSubjectRequest, principal: AuthPrincipal): Promise<StudentReportResponse> {
    const context = await StudentReportService.open(classId, month, principal);
    const student = await StudentReportService.studentOf(classId, studentId);
    const writers = context.writers.get(subjectId);
    if (!writers || !StudentReportService.mayWrite(principal) || !writers.includes(principal.claims.sub)) throw new ResponseError(403, ClassReportErrorMessage.NOT_WRITER);
    await StudentReportService.writeSubject(context.reportId, student.id, subjectId, request, principal.user.id);
    return StudentReportService.read(context, student, principal);
  }

  // The write itself, after the caller has decided who may: the teacher of the subject, or the mentor of the room of the student for Passion.
  static async writeSubject(reportId: string, studentId: string, subjectId: string, request: SaveStudentSubjectRequest, userId: string) {
    await serializable(async (tx) => {
      const report = await tx.classReport.findUniqueOrThrow({ where: { id: reportId }, select: { status: true } });
      if (!EDITABLE_STATUSES.includes(report.status)) throw new ResponseError(409, ClassReportErrorMessage.NOT_EDITABLE);
      const section = await tx.classReportSubject.findUnique({ where: { report_id_subject_id: { report_id: reportId, subject_id: subjectId } }, select: { objectives: true } });
      if (!section) throw new ResponseError(404, ClassReportErrorMessage.SECTION_NOT_FOUND);
      const known = new Set((section.objectives as unknown as ReportObjective[]).map((objective) => objective.id));
      if (Object.keys(request.levels).some((id) => !known.has(id))) throw new ResponseError(400, ClassReportErrorMessage.OBJECTIVE_UNKNOWN);
      // The row only holds the subjects until the homeroom teacher writes the student, so its version stays 0.
      const found = await tx.studentReport.findUnique({ where: { report_id_student_id: { report_id: reportId, student_id: studentId } }, select: { id: true } });
      const row = found ?? (await tx.studentReport.create({ data: { report_id: reportId, student_id: studentId, version: 0 }, select: { id: true } }));
      const current = await tx.studentReportSubject.findUnique({ where: { student_report_id_subject_id: { student_report_id: row.id, subject_id: subjectId } }, select: { id: true, version: true } });
      if ((current?.version ?? 0) !== request.expected_version) throw new ResponseError(409, ClassReportErrorMessage.VERSION_CONFLICT);
      if (current) await tx.studentReportSubject.update({ where: { id: current.id }, data: { highlight: request.highlight, levels: request.levels, version: { increment: 1 }, updated_by_id: userId } });
      else await tx.studentReportSubject.create({ data: { student_report_id: row.id, subject_id: subjectId, highlight: request.highlight, levels: request.levels, version: 1, updated_by_id: userId } });
    });
  }

  // Texts put into the students of the class at once: a highlight for the subjects the person writes, and the parts of the homeroom teacher. Only a part that is
  // still empty is filled, so what a teacher wrote is never replaced; the rest is counted and told.
  static async fill(classId: string, month: string, request: MonthlyFillRequest, principal: AuthPrincipal): Promise<ReportFillResponse> {
    const context = await StudentReportService.open(classId, month, principal);
    if (!StudentReportService.mayWrite(principal)) throw new ResponseError(403, ClassReportErrorMessage.NOT_WRITER);
    if (!EDITABLE_STATUSES.includes(context.status)) throw new ResponseError(409, ClassReportErrorMessage.NOT_EDITABLE);
    const students = new Set((await prismaClient.student.findMany({ where: { class_id: classId, is_active: true }, select: { id: true } })).map((row) => row.id));
    const sections = new Set((await prismaClient.classReportSubject.findMany({ where: { report_id: context.reportId }, select: { subject_id: true } })).map((row) => row.subject_id));
    const isHomeroom = context.homeroom.includes(principal.claims.sub);
    const tally = new FillTally();
    const allowed: MonthlyFillRequest["entries"] = [];
    for (const entry of request.entries) {
      const max = entry.field === MonthlyFillField.CLOSING ? LIMITS.REPORT_CLOSING_MAX : LIMITS.REPORT_TEXT_MAX;
      if (!students.has(entry.student_id)) tally.skip(ReportFillSkip.UNKNOWN_STUDENT);
      else if (entry.subject_id !== undefined && !sections.has(entry.subject_id)) tally.skip(ReportFillSkip.UNKNOWN_SUBJECT);
      else if (entry.subject_id !== undefined ? !context.writers.get(entry.subject_id)?.includes(principal.claims.sub) : !isHomeroom) tally.skip(ReportFillSkip.NOT_WRITER);
      else if (entry.text.length > max) tally.skip(ReportFillSkip.TOO_LONG);
      else allowed.push(entry);
    }
    for (const [studentId, entries] of groupBy(allowed, (entry) => entry.student_id)) {
      tally.add(await StudentReportService.fillStudent(context.reportId, studentId, entries, principal.user.id));
    }
    return tally.result();
  }

  private static async fillStudent(reportId: string, studentId: string, entries: MonthlyFillRequest["entries"], userId: string): Promise<{ filled: number; skipped: ReportFillSkip[] }> {
    return serializable(async (tx) => {
      const report = await tx.classReport.findUniqueOrThrow({ where: { id: reportId }, select: { status: true } });
      if (!EDITABLE_STATUSES.includes(report.status)) throw new ResponseError(409, ClassReportErrorMessage.NOT_EDITABLE);
      const found = await tx.studentReport.findUnique({ where: { report_id_student_id: { report_id: reportId, student_id: studentId } }, select: { id: true, areas_of_growth: true, goals_next_month: true, classroom_support: true, parental_support: true, closing: true } });
      const row = found ?? (await tx.studentReport.create({ data: { report_id: reportId, student_id: studentId, version: 0 }, select: { id: true, areas_of_growth: true, goals_next_month: true, classroom_support: true, parental_support: true, closing: true } }));
      let filled = 0;
      const skipped: ReportFillSkip[] = [];
      const own: Partial<Record<(typeof HOMEROOM_TEXTS)[number], string>> = {};
      for (const entry of entries.filter((item) => item.subject_id === undefined)) {
        const field = entry.field as (typeof HOMEROOM_TEXTS)[number];
        if (row[field].trim() !== "") skipped.push(ReportFillSkip.ALREADY_WRITTEN);
        else {
          own[field] = entry.text;
          filled += 1;
        }
      }
      if (Object.keys(own).length > 0) await tx.studentReport.update({ where: { id: row.id }, data: { ...own, version: { increment: 1 }, updated_by_id: userId } });
      for (const entry of entries.filter((item) => item.subject_id !== undefined)) {
        const subjectId = entry.subject_id!;
        const current = await tx.studentReportSubject.findUnique({ where: { student_report_id_subject_id: { student_report_id: row.id, subject_id: subjectId } }, select: { id: true, highlight: true } });
        if (current && current.highlight.trim() !== "") skipped.push(ReportFillSkip.ALREADY_WRITTEN);
        else {
          if (current) await tx.studentReportSubject.update({ where: { id: current.id }, data: { highlight: entry.text, version: { increment: 1 }, updated_by_id: userId } });
          else await tx.studentReportSubject.create({ data: { student_report_id: row.id, subject_id: subjectId, highlight: entry.text, levels: {}, version: 1, updated_by_id: userId } });
          filled += 1;
        }
      }
      return { filled, skipped };
    });
  }

  // What the homeroom teacher says of the student, while the report is a draft.
  static async save(classId: string, month: string, studentId: string, request: SaveStudentReportRequest, principal: AuthPrincipal): Promise<StudentReportResponse> {
    const context = await StudentReportService.open(classId, month, principal);
    const student = await StudentReportService.studentOf(classId, studentId);
    if (!StudentReportService.mayWrite(principal) || !context.homeroom.includes(principal.claims.sub)) throw new ResponseError(403, ClassReportErrorMessage.NOT_HOMEROOM);
    const { expected_version: expected, ...texts } = request;
    await serializable(async (tx) => {
      const report = await tx.classReport.findUniqueOrThrow({ where: { id: context.reportId }, select: { status: true } });
      if (!EDITABLE_STATUSES.includes(report.status)) throw new ResponseError(409, ClassReportErrorMessage.NOT_EDITABLE);
      const current = await tx.studentReport.findUnique({ where: { report_id_student_id: { report_id: context.reportId, student_id: student.id } }, select: { id: true, version: true } });
      if ((current?.version ?? 0) !== expected) throw new ResponseError(409, ClassReportErrorMessage.VERSION_CONFLICT);
      if (current) await tx.studentReport.update({ where: { id: current.id }, data: { ...texts, version: { increment: 1 }, updated_by_id: principal.user.id } });
      else await tx.studentReport.create({ data: { report_id: context.reportId, student_id: student.id, ...texts, updated_by_id: principal.user.id } });
    });
    return StudentReportService.read(context, student, principal);
  }

  // Every active student of the class against every subject of the report, with how much is written of each.
  static async overview(classId: string, month: string, principal: AuthPrincipal): Promise<ReportOverviewResponse> {
    const context = await StudentReportService.open(classId, month, principal);
    const sections = await prismaClient.classReportSubject.findMany({ where: { report_id: context.reportId }, select: { subject_id: true, subject_name: true, objectives: true, subject: { select: { pillar: true } } } });
    const students = await prismaClient.student.findMany({ where: { class_id: classId, is_active: true }, select: { id: true, full_name: true, nick_name: true }, orderBy: { full_name: "asc" } });
    const rows = await prismaClient.studentReport.findMany({ where: { report_id: context.reportId }, select: { student_id: true, areas_of_growth: true, goals_next_month: true, classroom_support: true, parental_support: true, closing: true, subjects: { select: { subject_id: true, highlight: true, levels: true } } } });
    const byStudent = new Map(rows.map((row) => [row.student_id, row]));
    const subjects = sections.map((section) => ({ id: section.subject_id, name: section.subject_name, pillar: section.subject.pillar })).sort(byPillarThenName);
    return {
      month,
      status: context.status,
      subjects,
      students: students.map((student) => {
        const row = byStudent.get(student.id);
        const filled = HOMEROOM_TEXTS.filter((key) => (row?.[key] ?? "").length > 0).length;
        const progress: Record<string, ReportProgress> = {};
        for (const section of sections) {
          const own = row?.subjects.find((subject) => subject.subject_id === section.subject_id);
          const objectives = section.objectives as unknown as ReportObjective[];
          const levels = (own?.levels ?? {}) as Record<string, number>;
          const marked = objectives.filter((objective) => levels[objective.id] !== undefined).length;
          const parts = [(own?.highlight ?? "").length > 0, ...objectives.map((objective) => levels[objective.id] !== undefined)];
          const done = parts.filter(Boolean).length;
          progress[section.subject_id] = done === 0 ? ReportProgress.EMPTY : done === parts.length && marked === objectives.length ? ReportProgress.DONE : ReportProgress.PARTIAL;
        }
        return { id: student.id, full_name: student.full_name, nick_name: student.nick_name, homeroom: filled === 0 ? ReportProgress.EMPTY : filled === HOMEROOM_TEXTS.length ? ReportProgress.DONE : ReportProgress.PARTIAL, subjects: progress };
      }),
    };
  }

  private static mayWrite(principal: AuthPrincipal) {
    return principal.user.permissions.includes(Permission.REPORT_WRITE);
  }

  // The report of the month must exist; the writers of each subject and the homeroom teachers are those of now.
  private static async open(classId: string, month: string, principal: AuthPrincipal) {
    const subjects = await ClassSubjectService.forClass(classId, principal);
    const report = await prismaClient.classReport.findUnique({ where: { class_id_kind_month: { kind: "MONTHLY", class_id: classId, month: monthStart(month) } }, select: { id: true, status: true } });
    if (!report) throw new ResponseError(404, ClassReportErrorMessage.SECTION_NOT_FOUND);
    const homeroom = (await prismaClient.teachingAssignment.findMany({ where: { class_id: classId, role: TeacherRole.HOMEROOM }, select: { member_person_id: true } })).map((row) => row.member_person_id);
    // Passion is written by the mentor of the room of the student, not by the teachers of the class.
    const passion = new Set((await prismaClient.subject.findMany({ where: { id: { in: subjects.map((row) => row.subject.id) }, pillar: ReportPillar.PASSION }, select: { id: true } })).map((row) => row.id));
    const writers = new Map(subjects.map((row) => [row.subject.id, passion.has(row.subject.id) ? [] : row.writers.map((writer) => writer.person_id)]));
    return { reportId: report.id, status: report.status, month, homeroom, writers };
  }

  private static async studentOf(classId: string, studentId: string) {
    const student = await prismaClient.student.findFirst({ where: { id: studentId, class_id: classId, is_active: true }, select: { id: true, full_name: true, nick_name: true, gender: true } });
    if (!student) throw new ResponseError(404, ClassReportErrorMessage.STUDENT_NOT_IN_CLASS);
    return student;
  }

  private static async read(context: Awaited<ReturnType<typeof StudentReportService.open>>, student: { id: string; full_name: string; nick_name: string; gender: string }, principal: AuthPrincipal): Promise<StudentReportResponse> {
    const draft = EDITABLE_STATUSES.includes(context.status) && StudentReportService.mayWrite(principal);
    const sections = await prismaClient.classReportSubject.findMany({ where: { report_id: context.reportId }, select: { subject_id: true, subject_name: true, scale: true, objectives: true, subject: { select: { pillar: true, homeroom_held: true } } } });
    const row = await prismaClient.studentReport.findUnique({
      where: { report_id_student_id: { report_id: context.reportId, student_id: student.id } },
      select: { areas_of_growth: true, goals_next_month: true, classroom_support: true, parental_support: true, closing: true, version: true, subjects: { select: { subject_id: true, highlight: true, levels: true, version: true } }, photos: { orderBy: [{ is_main: "desc" }, { created_at: "asc" }], select: { id: true, original_name: true, is_main: true } } },
    });
    const subjects = sections
      .map((section): StudentReportSubjectResponse => {
        const own = row?.subjects.find((subject) => subject.subject_id === section.subject_id);
        return {
          subject: { id: section.subject_id, name: section.subject_name, pillar: section.subject.pillar },
          homeroom_held: section.subject.homeroom_held,
          scale: section.scale,
          objectives: section.objectives as unknown as ReportObjective[],
          highlight: own?.highlight ?? "",
          levels: (own?.levels ?? {}) as Record<string, number>,
          version: own?.version ?? 0,
          can_write: draft && (context.writers.get(section.subject_id) ?? []).includes(principal.claims.sub),
        };
      })
      .sort((a, b) => byPillarThenName({ name: a.subject.name, pillar: a.subject.pillar }, { name: b.subject.name, pillar: b.subject.pillar }));
    const meta = await reportSheetMeta(prismaClient, student.id);
    const student_words = await reportPeople(prismaClient, student.id);
    return {
      student,
      class_label: meta.class_label,
      grade_id: meta.grade_id,
      student_words,
      month: context.month,
      status: context.status,
      areas_of_growth: row?.areas_of_growth ?? "",
      goals_next_month: row?.goals_next_month ?? "",
      classroom_support: row?.classroom_support ?? "",
      parental_support: row?.parental_support ?? "",
      closing: row?.closing ?? "",
      version: row?.version ?? 0,
      can_write: draft && context.homeroom.includes(principal.claims.sub),
      subjects,
      photos: (row?.photos ?? []).map((photo) => ({ id: photo.id, name: photo.original_name, is_main: photo.is_main })),
    };
  }
}
