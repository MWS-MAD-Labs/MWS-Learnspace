import { byPillarThenName, ClassReportErrorMessage, EDITABLE_STATUSES, photosOpen, ReportProgress, ReportSubjectSource } from "../constants/class-report";
import { ClassNarrativeLock } from "./class-narrative-lock";
import { ResponseError } from "../error/response-error";
import { ClassNarrativeStatus, ClassReportKind, TeacherRole } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import type { ReportObjective, ReportOverviewResponse, StudentReportResponse, StudentReportSubjectResponse } from "../model/class-report-model";
import { Permission } from "../permissions";
import { serializable } from "../utils/iep-transaction";
import type { SaveStudentReportRequest, SaveStudentSubjectRequest } from "../validation/class-report-validation";
import { reportPeople, reportSheetMeta } from "./iep-report-query";
import { fillTokens, monthLabel, tokenValues } from "../utils/narrative-tokens";
import { ClassSubjectService } from "./class-subject-service";
import { ClassAccessService } from "./class-access-service";
import { SubjectScaleService } from "./subject-scale-service";

const monthStart = (month: string) => new Date(`${month}-01T00:00:00.000Z`);
const HOMEROOM_TEXTS = ["highlights", "areas_of_growth", "goals_next_month", "classroom_support", "parental_support", "closing"] as const;

// What is said of each student in the monthly report of a class: by the teacher of each subject (highlight and levels), and by the homeroom teacher.
export class StudentReportService {
  static async get(classId: string, month: string, studentId: string, principal: AuthPrincipal): Promise<StudentReportResponse> {
    const context = await StudentReportService.open(classId, month, principal);
    const student = await StudentReportService.studentOf(classId, studentId);
    return StudentReportService.read(classId, context, student, principal);
  }

  // The highlight and the levels of one student for one subject, by the teacher of the subject while the report is a draft.
  static async saveSubject(classId: string, month: string, studentId: string, subjectId: string, request: SaveStudentSubjectRequest, principal: AuthPrincipal): Promise<StudentReportResponse> {
    const context = await StudentReportService.open(classId, month, principal);
    const student = await StudentReportService.studentOf(classId, studentId);
    const writers = context.writers.get(subjectId);
    if (!writers || !StudentReportService.mayWrite(principal) || !writers.includes(principal.claims.sub)) throw new ResponseError(403, ClassReportErrorMessage.NOT_WRITER);
    await StudentReportService.writeSubject(context.reportId, student.id, subjectId, request, principal.user.id);
    return StudentReportService.read(classId, context, student, principal);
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
      const current = await tx.studentReportSubject.findUnique({ where: { student_report_id_subject_id: { student_report_id: row.id, subject_id: subjectId } }, select: { id: true, version: true, highlight: true, levels: true, objectives: true } });
      if ((current?.version ?? 0) !== request.expected_version) throw new ResponseError(409, ClassReportErrorMessage.VERSION_CONFLICT);
      if (await ClassNarrativeLock.subjectLocked(tx, reportId, subjectId)) {
        // The levels come from the narrative, like the words: only the ones kept can be sent.
        ClassNarrativeLock.assertSame({ highlight: current?.highlight ?? "" }, { highlight: request.highlight }, ["highlight"]);
        ClassNarrativeLock.assertLevels((current?.levels ?? {}) as Record<string, number>, request.levels);
      }
      if (current) await tx.studentReportSubject.update({ where: { id: current.id }, data: { highlight: request.highlight, levels: request.levels, version: { increment: 1 }, updated_by_id: userId } });
      else await tx.studentReportSubject.create({ data: { student_report_id: row.id, subject_id: subjectId, highlight: request.highlight, levels: request.levels, version: 1, updated_by_id: userId } });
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
      // The highlights and the parts of the homeroom teacher come from the homeroom summary of the narrative.
      const kept = current ? await tx.studentReport.findUniqueOrThrow({ where: { id: current.id }, select: { highlights: true, areas_of_growth: true, goals_next_month: true, classroom_support: true, parental_support: true, closing: true } }) : {};
      ClassNarrativeLock.assertSame(kept as Record<string, string>, texts, HOMEROOM_TEXTS);
      if (current) await tx.studentReport.update({ where: { id: current.id }, data: { ...texts, version: { increment: 1 }, updated_by_id: principal.user.id } });
      else await tx.studentReport.create({ data: { report_id: context.reportId, student_id: student.id, ...texts, updated_by_id: principal.user.id } });
    });
    return StudentReportService.read(classId, context, student, principal);
  }

  // Every active student of the class against every subject of the report, with how much is written of each.
  static async overview(classId: string, month: string, principal: AuthPrincipal): Promise<ReportOverviewResponse> {
    const context = await StudentReportService.open(classId, month, principal);
    const sections = await prismaClient.classReportSubject.findMany({ where: { report_id: context.reportId }, select: { subject_id: true, subject_name: true, objectives: true, subject: { select: { pillar: true } } } });
    const students = await prismaClient.student.findMany({ where: { class_id: classId, is_active: true }, select: { id: true, nis: true, full_name: true, nick_name: true }, orderBy: { full_name: "asc" } });
    const rows = await prismaClient.studentReport.findMany({ where: { report_id: context.reportId }, select: { student_id: true, highlights: true, areas_of_growth: true, goals_next_month: true, classroom_support: true, parental_support: true, closing: true, subjects: { select: { subject_id: true, highlight: true, levels: true } } } });
    const byStudent = new Map(rows.map((row) => [row.student_id, row]));
    const photoRows = await prismaClient.classReportPhoto.findMany({ where: { student_report: { report_id: context.reportId } }, select: { student_report: { select: { student_id: true } } } });
    const photoCount = new Map<string, number>();
    for (const photo of photoRows) photoCount.set(photo.student_report.student_id, (photoCount.get(photo.student_report.student_id) ?? 0) + 1);
    const subjects = sections.map((section) => ({ id: section.subject_id, name: section.subject_name, pillar: section.subject.pillar })).sort(byPillarThenName);
    const report = await prismaClient.classReport.findUniqueOrThrow({ where: { id: context.reportId }, select: { class_id: true, month: true } });
    const narrative = await prismaClient.classNarrative.findUnique({ where: { class_id_kind_month: { class_id: report.class_id, kind: ClassReportKind.MONTHLY, month: report.month } }, select: { status: true } });
    const approved = narrative?.status === ClassNarrativeStatus.APPROVED;
    return {
      month,
      narrative_approved: approved,
      can_add_photos: context.photosOpen && principal.user.permissions.includes(Permission.REPORT_WRITE) && (await ClassAccessService.isHomeroom(classId, principal)),
      status: context.status,
      subjects,
      students: students.map((student) => {
        const row = byStudent.get(student.id);
        const filled = HOMEROOM_TEXTS.filter((key) => (row?.[key] ?? "").length > 0).length;
        const progress: Record<string, ReportProgress> = {};
        for (const section of sections) {
          // Every subject is supplied by the narrative. A student an objective does not assess has no level there.
          progress[section.subject_id] = approved ? ReportProgress.DONE : ReportProgress.EMPTY;
        }
        return { id: student.id, nis: student.nis, full_name: student.full_name, nick_name: student.nick_name, photos: photoCount.get(student.id) ?? 0, homeroom: filled === 0 ? ReportProgress.EMPTY : filled === HOMEROOM_TEXTS.length ? ReportProgress.DONE : ReportProgress.PARTIAL, subjects: progress };
      }),
    };
  }

  private static mayWrite(principal: AuthPrincipal) {
    return principal.user.permissions.includes(Permission.REPORT_WRITE);
  }

  // The report of the month must exist; the writers of each subject and the homeroom teachers are those of now.
  static async open(classId: string, month: string, principal: AuthPrincipal) {
    const subjects = await ClassSubjectService.forClass(classId, principal);
    const report = await prismaClient.classReport.findUnique({ where: { class_id_kind_month: { kind: "MONTHLY", class_id: classId, month: monthStart(month) } }, select: { id: true, status: true, delivery_state: true } });
    if (!report) throw new ResponseError(404, ClassReportErrorMessage.SECTION_NOT_FOUND);
    const homeroom = (await prismaClient.teachingAssignment.findMany({ where: { class_id: classId, role: TeacherRole.HOMEROOM }, select: { member_person_id: true } })).map((row) => row.member_person_id);
    const writers = new Map(subjects.map((row) => [row.subject.id, row.writers.map((writer) => writer.person_id)]));
    const names = new Map(subjects.map((row) => [row.subject.id, row.writers.map((writer) => ({ person_id: writer.person_id, name: writer.name }))]));
    return { reportId: report.id, status: report.status, photosOpen: photosOpen(report), month, homeroom, writers, names };
  }

  private static async studentOf(classId: string, studentId: string) {
    const student = await prismaClient.student.findFirst({ where: { id: studentId, class_id: classId, is_active: true }, select: { id: true, full_name: true, nick_name: true, gender: true, grade_id: true } });
    if (!student) throw new ResponseError(404, ClassReportErrorMessage.STUDENT_NOT_IN_CLASS);
    return student;
  }

  private static async read(classId: string, context: Awaited<ReturnType<typeof StudentReportService.open>>, student: { id: string; full_name: string; nick_name: string; gender: string; grade_id: string | null }, principal: AuthPrincipal): Promise<StudentReportResponse> {
    const draft = EDITABLE_STATUSES.includes(context.status) && StudentReportService.mayWrite(principal);
    const sections = await prismaClient.classReportSubject.findMany({ where: { report_id: context.reportId }, select: { subject_id: true, subject_name: true, scale: true, objectives: true, subject: { select: { pillar: true, homeroom_held: true } } } });
    const classSubjects = await ClassSubjectService.compose(classId);
    const narrativeSections = await prismaClient.classNarrative.findUnique({
      where: { class_id_kind_month: { class_id: classId, kind: ClassReportKind.MONTHLY, month: monthStart(context.month) } },
      select: { subjects: { select: { subject_id: true, writer_person_id: true, objectives: true } } },
    });
    // A Monthly student report follows the Narrative. A class subject held by Homeroom is only an available option until a teacher adds it as a Learning Objective.
    const narrativeSubjectIds = new Set([
      ...(narrativeSections?.subjects.filter((subject) => subject.writer_person_id !== null || (Array.isArray(subject.objectives) && subject.objectives.length > 0)).map((subject) => subject.subject_id) ?? []),
      ...classSubjects.filter((subject) => subject.source === ReportSubjectSource.SUBJECT_TEACHER).map((subject) => subject.subject.id),
    ]);
    const applicable = new Set([...narrativeSubjectIds].filter((subjectId) => {
      const classSubject = classSubjects.find((subject) => subject.subject.id === subjectId);
      return !student.grade_id || !classSubject || classSubject.grades.some((grade) => grade.id === student.grade_id);
    }));
    const row = await prismaClient.studentReport.findUnique({
      where: { report_id_student_id: { report_id: context.reportId, student_id: student.id } },
      select: { highlights: true, areas_of_growth: true, goals_next_month: true, classroom_support: true, parental_support: true, closing: true, version: true, subjects: { select: { subject_id: true, highlight: true, levels: true, objectives: true, version: true } }, photos: { orderBy: [{ is_main: "desc" }, { created_at: "asc" }], select: { id: true, original_name: true, is_main: true } } },
    });
    const levelNames = await SubjectScaleService.forReportId(context.reportId);
    const subjects = sections
      .filter((section) => applicable.has(section.subject_id))
      .map((section): StudentReportSubjectResponse => {
        const own = row?.subjects.find((subject) => subject.subject_id === section.subject_id);
        return {
          subject: { id: section.subject_id, name: section.subject_name, pillar: section.subject.pillar },
          homeroom_held: section.subject.homeroom_held,
          scale: section.scale,
          level_names: levelNames[section.scale],
          objectives: (own?.objectives ?? section.objectives) as unknown as ReportObjective[],
          highlight: own?.highlight ?? "",
          levels: (own?.levels ?? {}) as Record<string, number>,
          version: own?.version ?? 0,
          can_write: draft && (context.writers.get(section.subject_id) ?? []).includes(principal.claims.sub),
        };
      })
      .sort((a, b) => byPillarThenName({ name: a.subject.name, pillar: a.subject.pillar }, { name: b.subject.name, pillar: b.subject.pillar }));
    const report = await prismaClient.classReport.findUniqueOrThrow({ where: { id: context.reportId }, select: { class_id: true, month: true, focus_general: true } });
    const narrative = await prismaClient.classNarrative.findUnique({
      where: { class_id_kind_month: { class_id: report.class_id, kind: ClassReportKind.MONTHLY, month: report.month } },
      select: {
        status: true,
        groups: {
          where: { subject_id: null },
          select: { level: true, is_rest: true, members: { where: { student_id: student.id }, select: { id: true } } },
        },
      },
    });
    const summaryLevel = narrative?.groups.find((group) => group.members.length > 0)?.level ?? narrative?.groups.find((group) => group.is_rest)?.level ?? null;
    const meta = await reportSheetMeta(prismaClient, student.id);
    const student_words = await reportPeople(prismaClient, student.id);
    return {
      student,
      narrative_approved: narrative?.status === ClassNarrativeStatus.APPROVED,
      class_label: meta.class_label,
      grade_id: meta.grade_id,
      student_words,
      month: context.month,
      status: context.status,
      // One text for the class, with the words that change for each student put in for this one.
      focus_general: fillTokens(report.focus_general, tokenValues({ full_name: student.full_name, class_label: meta.class_label }, student_words, monthLabel(context.month))),
      summary_level: summaryLevel,
      highlights: row?.highlights ?? "",
      areas_of_growth: row?.areas_of_growth ?? "",
      goals_next_month: row?.goals_next_month ?? "",
      classroom_support: row?.classroom_support ?? "",
      parental_support: row?.parental_support ?? "",
      closing: row?.closing ?? "",
      version: row?.version ?? 0,
      can_write: draft && context.homeroom.includes(principal.claims.sub),
      // The photos stay open after approval, until the report is sent: they are its Final Check.
      can_add_photos: context.photosOpen && StudentReportService.mayWrite(principal) && context.homeroom.includes(principal.claims.sub),
      subjects,
      photos: (row?.photos ?? []).map((photo) => ({ id: photo.id, name: photo.original_name, is_main: photo.is_main })),
    };
  }
}
