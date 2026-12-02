import { EDITABLE_STATUSES, PERIOD_KIND, type PeriodKind } from "../constants/class-report";
import { LIMITS } from "../constants/limits";
import { PcMentorErrorMessage } from "../constants/pc-mentor";
import { ResponseError } from "../error/response-error";
import { PcMentorStatus, PcPlacementStatus, ReportPillar } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import type { ReportObjective } from "../model/class-report-model";
import type { PcMentorMonthlyResponse, PcMentorPeriodResponse, PcMentorReportItem, PcMentorStudentsResponse } from "../model/pc-mentor-model";
import { Permission } from "../permissions";
import type { SaveStudentSubjectRequest } from "../validation/class-report-validation";
import type { SaveMidStudentRequest } from "../validation/mid-semester-report-validation";
import { MidSemesterPhotoService } from "./mid-semester-photo-service";
import { MidSemesterReportService } from "./mid-semester-report-service";
import { StudentReportService } from "./student-report-service";

// The newest reports of a class that are listed to a mentor.
const REPORTS_PER_CLASS_MAX = LIMITS.PC_REPORTS_MAX;
const monthStart = (month: string) => new Date(`${month}-01T00:00:00.000Z`);
const TEXT_KEYS = ["accomplishments", "areas_of_growth", "classroom_support", "parental_support", "closing"] as const;
type Texts = Record<(typeof TEXT_KEYS)[number], string>;
const textsOf = (value: unknown): Texts => ({ accomplishments: "", areas_of_growth: "", classroom_support: "", parental_support: "", closing: "", ...(value as Partial<Texts>) });

// The mentor of a PC room writes the Passion part of the report of each student placed in it, and sees nothing else of the student or the class.
// The mentor and the placement are those of now, as the writers of the other subjects are.
export class PcMentorService {
  static async students(principal: AuthPrincipal): Promise<PcMentorStudentsResponse> {
    const rooms = await prismaClient.pcRoom.findMany({
      where: { is_active: true, mentors: { some: { member_person_id: principal.claims.sub, status: PcMentorStatus.ACTIVE } } },
      select: {
        id: true,
        name: true,
        day: true,
        placements: {
          where: { status: PcPlacementStatus.ACTIVE, student: { is_active: true } },
          select: { student: { select: { id: true, full_name: true, nick_name: true, class: { select: { id: true, name: true } } } } },
        },
      },
      orderBy: [{ name: "asc" }, { id: "asc" }],
    });
    const classIds = [...new Set(rooms.flatMap((room) => room.placements.map(({ student }) => student.class?.id).filter((id): id is string => Boolean(id))))];
    const opened = await prismaClient.classReport.findMany({
      where: { class_id: { in: classIds } },
      select: { class_id: true, kind: true, month: true, status: true, semester: { select: { id: true, name: true } } },
      orderBy: [{ month: "desc" }, { id: "asc" }],
    });
    const reportsOf = (classId: string): PcMentorReportItem[] =>
      opened
        .filter((row) => row.class_id === classId)
        .slice(0, REPORTS_PER_CLASS_MAX)
        .map((row) =>
          row.kind === "MONTHLY"
            ? { kind: "MONTHLY", key: row.month.toISOString().slice(0, 7), label: null, status: row.status }
            : { kind: row.kind as "MID_SEMESTER" | "SEMESTER", key: row.semester!.id, label: `${PERIOD_KIND[row.kind as PeriodKind].title} ${row.semester!.name}`, status: row.status },
        );
    return {
      rooms: rooms.map((room) => ({
        id: room.id,
        name: room.name,
        day: room.day,
        students: room.placements
          .map(({ student }) => ({ id: student.id, full_name: student.full_name, nick_name: student.nick_name, class: student.class!, reports: student.class ? reportsOf(student.class.id) : [] }))
          .filter((student) => student.class)
          .sort((a, b) => a.full_name.localeCompare(b.full_name)),
      })),
    };
  }

  // 403 unless the person is an active mentor of the room the student is placed in.
  private static async student(studentId: string, principal: AuthPrincipal) {
    const placement = await prismaClient.pcPlacement.findFirst({
      where: {
        student_id: studentId,
        status: PcPlacementStatus.ACTIVE,
        student: { is_active: true, class_id: { not: null } },
        room: { is_active: true, mentors: { some: { member_person_id: principal.claims.sub, status: PcMentorStatus.ACTIVE } } },
      },
      select: { student: { select: { id: true, full_name: true, nick_name: true, class: { select: { id: true, name: true } } } } },
    });
    if (!placement?.student.class) throw new ResponseError(403, PcMentorErrorMessage.NOT_MENTOR);
    return { ...placement.student, class: placement.student.class };
  }

  private static mayWrite(principal: AuthPrincipal, status: string) {
    return principal.user.permissions.includes(Permission.REPORT_WRITE) && EDITABLE_STATUSES.includes(status as never);
  }

  private static async passionSubjectIds(reportId: string): Promise<Set<string>> {
    const rows = await prismaClient.classReportSubject.findMany({ where: { report_id: reportId, subject: { pillar: ReportPillar.PASSION } }, select: { subject_id: true } });
    return new Set(rows.map((row) => row.subject_id));
  }

  private static async monthlyReport(classId: string, month: string) {
    const report = await prismaClient.classReport.findUnique({ where: { class_id_kind_month: { kind: "MONTHLY", class_id: classId, month: monthStart(month) } }, select: { id: true, status: true } });
    if (!report) throw new ResponseError(404, PcMentorErrorMessage.REPORT_NOT_OPENED);
    return report;
  }

  static async monthly(studentId: string, month: string, principal: AuthPrincipal): Promise<PcMentorMonthlyResponse> {
    const student = await PcMentorService.student(studentId, principal);
    const report = await PcMentorService.monthlyReport(student.class.id, month);
    const sections = await prismaClient.classReportSubject.findMany({
      where: { report_id: report.id, subject: { pillar: ReportPillar.PASSION } },
      select: { subject_id: true, subject_name: true, scale: true, objectives: true },
      orderBy: { subject_name: "asc" },
    });
    const own = await prismaClient.studentReport.findUnique({ where: { report_id_student_id: { report_id: report.id, student_id: studentId } }, select: { subjects: { select: { subject_id: true, highlight: true, levels: true, version: true } } } });
    return {
      student: { id: student.id, full_name: student.full_name, nick_name: student.nick_name },
      class: student.class,
      status: report.status,
      can_write: PcMentorService.mayWrite(principal, report.status),
      month,
      subjects: sections.map((section) => {
        const entry = own?.subjects.find((item) => item.subject_id === section.subject_id);
        return {
          subject: { id: section.subject_id, name: section.subject_name },
          scale: section.scale,
          objectives: section.objectives as unknown as ReportObjective[],
          highlight: entry?.highlight ?? "",
          levels: (entry?.levels ?? {}) as Record<string, number>,
          version: entry?.version ?? 0,
        };
      }),
    };
  }

  static async saveMonthly(studentId: string, month: string, subjectId: string, request: SaveStudentSubjectRequest, principal: AuthPrincipal): Promise<PcMentorMonthlyResponse> {
    const student = await PcMentorService.student(studentId, principal);
    const report = await PcMentorService.monthlyReport(student.class.id, month);
    if (!PcMentorService.mayWrite(principal, report.status)) throw new ResponseError(403, PcMentorErrorMessage.NOT_MENTOR);
    if (!(await PcMentorService.passionSubjectIds(report.id)).has(subjectId)) throw new ResponseError(403, PcMentorErrorMessage.NOT_PASSION);
    await StudentReportService.writeSubject(report.id, studentId, subjectId, request, principal.user.id);
    return PcMentorService.monthly(studentId, month, principal);
  }

  static async period(kind: PeriodKind, semesterId: string, studentId: string, principal: AuthPrincipal): Promise<PcMentorPeriodResponse> {
    const student = await PcMentorService.student(studentId, principal);
    const context = await MidSemesterReportService.contextOf(kind, student.class.id, semesterId);
    const passion = context.activities.filter((row) => row.pillar === ReportPillar.PASSION);
    const sections = await prismaClient.classReportSubject.findMany({ where: { report_id: context.reportId, subject_id: { in: passion.map((row) => row.subject.id) } }, select: { subject_id: true, focus: true } });
    const own = await prismaClient.studentReport.findUnique({ where: { report_id_student_id: { report_id: context.reportId, student_id: studentId } }, select: { photos: { orderBy: { created_at: "asc" }, select: { id: true, original_name: true, subject_id: true } }, subjects: { select: { subject_id: true, texts: true, version: true } } } });
    return {
      student: { id: student.id, full_name: student.full_name, nick_name: student.nick_name },
      class: student.class,
      status: context.status,
      can_write: PcMentorService.mayWrite(principal, context.status),
      semester: { id: context.semester.id, name: `${PERIOD_KIND[kind].title} ${context.semester.name}` },
      activities: passion
        .filter((row) => sections.some((section) => section.subject_id === row.subject.id))
        .map((row) => {
          const entry = own?.subjects.find((item) => item.subject_id === row.subject.id);
          return {
            subject: { id: row.subject.id, name: row.subject.name },
            learning_focus: sections.find((section) => section.subject_id === row.subject.id)!.focus,
            ...textsOf(entry?.texts),
            version: entry?.version ?? 0,
            photos: (own?.photos ?? []).filter((photo) => photo.subject_id === row.subject.id).map((photo) => ({ id: photo.id, name: photo.original_name })),
          };
        })
        .sort((a, b) => a.subject.name.localeCompare(b.subject.name)),
    };
  }

  static async savePeriod(kind: PeriodKind, semesterId: string, studentId: string, subjectId: string, request: SaveMidStudentRequest, principal: AuthPrincipal): Promise<PcMentorPeriodResponse> {
    const student = await PcMentorService.student(studentId, principal);
    const context = await MidSemesterReportService.contextOf(kind, student.class.id, semesterId);
    if (!PcMentorService.mayWrite(principal, context.status)) throw new ResponseError(403, PcMentorErrorMessage.NOT_MENTOR);
    if (context.activities.find((row) => row.subject.id === subjectId)?.pillar !== ReportPillar.PASSION) throw new ResponseError(403, PcMentorErrorMessage.NOT_PASSION);
    await MidSemesterReportService.writeStudent(context.reportId, studentId, subjectId, request, principal.user.id);
    return PcMentorService.period(kind, semesterId, studentId, principal);
  }

  // The student, the report and the Passion subject a photo is about, for a mentor who may write it.
  private static async photoTarget(kind: PeriodKind, semesterId: string, studentId: string, subjectId: string, principal: AuthPrincipal, write: boolean) {
    const student = await PcMentorService.student(studentId, principal);
    const context = await MidSemesterReportService.contextOf(kind, student.class.id, semesterId);
    if (write && !PcMentorService.mayWrite(principal, context.status)) throw new ResponseError(403, PcMentorErrorMessage.NOT_MENTOR);
    if (context.activities.find((row) => row.subject.id === subjectId)?.pillar !== ReportPillar.PASSION) throw new ResponseError(403, PcMentorErrorMessage.NOT_PASSION);
    return context;
  }

  static async addPhoto(kind: PeriodKind, semesterId: string, studentId: string, subjectId: string, file: File, principal: AuthPrincipal): Promise<PcMentorPeriodResponse> {
    const context = await PcMentorService.photoTarget(kind, semesterId, studentId, subjectId, principal, true);
    await MidSemesterPhotoService.add(context.reportId, context.status, studentId, subjectId, file, principal.user.id);
    return PcMentorService.period(kind, semesterId, studentId, principal);
  }

  static async removePhoto(kind: PeriodKind, semesterId: string, studentId: string, subjectId: string, photoId: string, principal: AuthPrincipal): Promise<PcMentorPeriodResponse> {
    const context = await PcMentorService.photoTarget(kind, semesterId, studentId, subjectId, principal, true);
    await MidSemesterPhotoService.drop(context.reportId, context.status, studentId, subjectId, photoId);
    return PcMentorService.period(kind, semesterId, studentId, principal);
  }

  static async readPhoto(kind: PeriodKind, semesterId: string, studentId: string, subjectId: string, photoId: string, principal: AuthPrincipal) {
    const context = await PcMentorService.photoTarget(kind, semesterId, studentId, subjectId, principal, false);
    return MidSemesterPhotoService.read(context.reportId, studentId, subjectId, photoId);
  }
}
