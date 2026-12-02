import { PERIOD_KIND, type PeriodKind, MID_REQUIRED_TEXTS, MID_TEXT_FIELDS, VACCINES, MidSemesterErrorMessage, REPORT_PILLAR_ORDER, ReportProgress, EDITABLE_STATUSES, ClassReportErrorMessage } from "../constants/class-report";
import { ResponseError } from "../error/response-error";
import { ReportPhotoSlot, ReportPillar } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import type { MidActivityResponse, MidHealthResponse, MidOverviewResponse, MidPillarResponse, MidSemesterReportResponse, MidStudentActivityResponse, MidStudentReportResponse } from "../model/mid-semester-report-model";
import { Permission } from "../permissions";
import { formatIsoDate } from "../utils/date";
import { serializable } from "../utils/iep-transaction";
import type { SaveMidFocusRequest, SaveMidStudentRequest } from "../validation/mid-semester-report-validation";
import { PeriodFillField, ReportFillSkip } from "../constants/class-report-fill";
import { LIMITS } from "../constants/limits";
import type { ReportFillResponse } from "../model/class-report-fill-model";
import { FillTally, groupBy } from "../utils/report-fill";
import type { PeriodFillRequest } from "../validation/class-report-fill-validation";
import { ClassAccessService } from "./class-access-service";
import { ClassReportDeliveryService } from "./class-report-delivery-service";
import { ClassReportReviewService } from "./class-report-review-service";
import { ClassSubjectService } from "./class-subject-service";
import { reportPeople, reportSheetMeta } from "./iep-report-query";
import { MidSemesterMtssService } from "./mid-semester-mtss-service";
import { StudentHealthService } from "./student-health-service";

type Texts = Record<(typeof MID_TEXT_FIELDS)[number], string>;
type Progress = "EMPTY" | "PARTIAL" | "DONE";

const emptyTexts = (): Texts => ({ accomplishments: "", areas_of_growth: "", classroom_support: "", parental_support: "", closing: "" });
const textsOf = (value: unknown): Texts => ({ ...emptyTexts(), ...(value as Partial<Texts>) });

// How far one student is in one activity: the learning focus of the class and the four texts about the student that count; the closing line is free.
export function activityProgress(focus: string, texts: Texts): Progress {
  const parts = [focus.trim() !== "", ...MID_REQUIRED_TEXTS.map((field) => texts[field].trim() !== "")];
  const done = parts.filter(Boolean).length;
  return done === 0 ? ReportProgress.EMPTY : done === parts.length ? ReportProgress.DONE : ReportProgress.PARTIAL;
}

const groupByPillar = <T extends { pillar: ReportPillar }>(items: readonly T[]): MidPillarResponse<T>[] =>
  REPORT_PILLAR_ORDER.flatMap((pillar) => {
    const activities = items.filter((item) => item.pillar === pillar);
    return activities.length === 0 ? [] : [{ pillar, activities }];
  });

// The Mid Semester report of a class: the first half of a semester, by the pillars of the philosophy of the school. Each activity (a subject placed under
// a pillar) has the learning focus of the class and, for every student, the texts of its teacher and a Gallery. The report goes through the same review as the
// monthly one.
export class MidSemesterReportService {
  // The semester of the class the report is for, with the first day of the report and the day it ends: the mid semester date for the Mid Semester report
  // (a semester without one has none), the end of the semester for the Semester report.
  private static async semesterOf(kind: PeriodKind, classId: string, semesterId: string) {
    const klass = await prismaClient.class.findUniqueOrThrow({ where: { id: classId }, select: { academic_year_id: true } });
    const semester = await prismaClient.semester.findFirst({ where: { id: semesterId, academic_year_id: klass.academic_year_id }, select: { id: true, name: true, position: true, start_date: true, half_end_date: true, end_date: true } });
    if (!semester) throw new ResponseError(404, MidSemesterErrorMessage.SEMESTER_NOT_FOUND);
    const period_end = semester[PERIOD_KIND[kind].endField];
    if (!period_end) throw new ResponseError(409, MidSemesterErrorMessage.NO_MID_DATE);
    return { id: semester.id, name: semester.name, position: semester.position, start_date: semester.start_date, period_end };
  }

  // The activities of the class: its subjects under a pillar, each with who writes it.
  private static async activitiesOf(classId: string) {
    const subjects = await ClassSubjectService.compose(classId);
    const placed = await prismaClient.subject.findMany({ where: { id: { in: subjects.map((row) => row.subject.id) }, pillar: { not: null } }, select: { id: true, pillar: true } });
    const pillars = new Map(placed.map((row) => [row.id, row.pillar!]));
    return subjects.filter((row) => pillars.has(row.subject.id)).map((row) => ({ ...row, pillar: pillars.get(row.subject.id)! }));
  }

  // The report, made the first time it is asked for with a section for each activity, and a section added for an activity that came into the class since.
  static async get(kind: PeriodKind, classId: string, semesterId: string, principal: AuthPrincipal): Promise<MidSemesterReportResponse> {
    await ClassAccessService.assertActiveClass(classId);
    await ClassAccessService.assertCanSee(classId, principal);
    const semester = await MidSemesterReportService.semesterOf(kind, classId, semesterId);
    const activities = await MidSemesterReportService.activitiesOf(classId);
    await serializable(async (tx) => {
      const found = await tx.classReport.findUnique({ where: { class_id_kind_month: { kind, class_id: classId, month: semester.start_date } }, select: { id: true } });
      const report = found ?? (await tx.classReport.create({ data: { kind, class_id: classId, month: semester.start_date, semester_id: semester.id, created_by_id: principal.user.id }, select: { id: true } }));
      const have = new Set((await tx.classReportSubject.findMany({ where: { report_id: report.id }, select: { subject_id: true } })).map((row) => row.subject_id));
      const missing = activities.filter((row) => !have.has(row.subject.id));
      if (missing.length > 0) await tx.classReportSubject.createMany({ data: missing.map((row) => ({ report_id: report.id, subject_id: row.subject.id, subject_name: row.subject.name, scale: row.scale })) });
    });
    return MidSemesterReportService.read(kind, classId, semesterId, principal);
  }

  // The learning focus of an activity, written by the teacher of the activity in the class while the report is a draft.
  static async saveFocus(kind: PeriodKind, classId: string, semesterId: string, subjectId: string, request: SaveMidFocusRequest, principal: AuthPrincipal): Promise<MidSemesterReportResponse> {
    const context = await MidSemesterReportService.context(kind, classId, semesterId, principal);
    MidSemesterReportService.assertWriter(context.writers.get(subjectId), principal);
    await serializable(async (tx) => {
      const report = await tx.classReport.findUniqueOrThrow({ where: { id: context.reportId }, select: { status: true } });
      if (!EDITABLE_STATUSES.includes(report.status)) throw new ResponseError(409, ClassReportErrorMessage.NOT_EDITABLE);
      const section = await tx.classReportSubject.findUnique({ where: { report_id_subject_id: { report_id: context.reportId, subject_id: subjectId } }, select: { id: true, version: true } });
      if (!section) throw new ResponseError(404, MidSemesterErrorMessage.ACTIVITY_NOT_FOUND);
      if (section.version !== request.expected_version) throw new ResponseError(409, ClassReportErrorMessage.VERSION_CONFLICT);
      await tx.classReportSubject.update({ where: { id: section.id }, data: { focus: request.learning_focus, version: { increment: 1 }, updated_by_id: principal.user.id } });
    });
    return MidSemesterReportService.read(kind, classId, semesterId, principal);
  }

  // Who may write which activity, and the report they are in. 404 when the report was never opened.
  static async context(kind: PeriodKind, classId: string, semesterId: string, principal: AuthPrincipal) {
    await ClassAccessService.assertActiveClass(classId);
    await ClassAccessService.assertCanSee(classId, principal);
    return MidSemesterReportService.contextOf(kind, classId, semesterId);
  }

  // The same without asking who is looking: for what is kept as it was, such as the copy a guardian reads.
  static async contextOf(kind: PeriodKind, classId: string, semesterId: string) {
    const semester = await MidSemesterReportService.semesterOf(kind, classId, semesterId);
    const report = await prismaClient.classReport.findUnique({ where: { class_id_kind_month: { kind, class_id: classId, month: semester.start_date } }, select: { id: true, status: true, version: true } });
    if (!report) throw new ResponseError(404, MidSemesterErrorMessage.ACTIVITY_NOT_FOUND);
    const activities = await MidSemesterReportService.activitiesOf(classId);
    return { kind, reportId: report.id, status: report.status, version: report.version, semester, activities, writers: new Map(activities.map((row) => [row.subject.id, row.writers.map((writer) => writer.person_id)])) };
  }

  static assertWriter(writers: readonly string[] | undefined, principal: AuthPrincipal) {
    if (!writers || !principal.user.permissions.includes(Permission.REPORT_WRITE) || !writers.includes(principal.claims.sub)) throw new ResponseError(403, MidSemesterErrorMessage.NOT_ACTIVITY_WRITER);
  }

  private static async read(kind: PeriodKind, classId: string, semesterId: string, principal: AuthPrincipal): Promise<MidSemesterReportResponse> {
    const context = await MidSemesterReportService.context(kind, classId, semesterId, principal);
    const report = await prismaClient.classReport.findUniqueOrThrow({
      where: { id: context.reportId },
      select: { id: true, status: true, version: true, delivery_state: true, send_on: true, delivery_note: true, class: { select: { id: true, name: true } }, subjects: { select: { subject_id: true, focus: true, version: true } } },
    });
    const sections = new Map(report.subjects.map((row) => [row.subject_id, row]));
    const permissions = principal.user.permissions;
    const editable = EDITABLE_STATUSES.includes(report.status);
    const activities: (MidActivityResponse & { pillar: ReportPillar })[] = context.activities
      .filter((row) => sections.has(row.subject.id))
      .map((row) => ({ pillar: row.pillar, subject: row.subject, learning_focus: sections.get(row.subject.id)!.focus, version: sections.get(row.subject.id)!.version, source: row.source, writers: row.writers, homeroom_held: row.homeroom_held, can_write: editable && permissions.includes(Permission.REPORT_WRITE) && row.writers.some((writer) => writer.person_id === principal.claims.sub) }))
      .sort((a, b) => a.subject.name.localeCompare(b.subject.name));
    const homeroom = editable && permissions.includes(Permission.REPORT_WRITE) && (await ClassAccessService.isHomeroom(classId, principal));
    const readiness = editable ? await MidSemesterReportService.readiness(context.reportId, classId) : { ready: false, notReady: 0 };
    const sending = await ClassReportDeliveryService.responseOf(report, classId, principal);
    return {
      id: report.id,
      class: report.class,
      semester: { id: context.semester.id, name: context.semester.name, position: context.semester.position, start_date: formatIsoDate(context.semester.start_date), mid_date: formatIsoDate(context.semester.period_end), period_end: formatIsoDate(context.semester.period_end), kind: context.kind },
      status: report.status,
      version: report.version,
      pillars: groupByPillar(activities).map((group) => ({ pillar: group.pillar, activities: group.activities.map(({ pillar: _pillar, ...rest }) => rest) })),
      can_send: homeroom,
      can_submit: homeroom && readiness.ready,
      can_review: ClassReportReviewService.canReview(report.status, permissions),
      not_ready_students: readiness.notReady,
      reviews: await ClassReportReviewService.reviews(report.id),
      delivery: sending.delivery,
      can_resend: sending.canResend,
    };
  }

  // How far every active student of the class is in every activity of the report.
  static async progress(reportId: string, classId: string) {
    const sections = await prismaClient.classReportSubject.findMany({ where: { report_id: reportId }, select: { subject_id: true, subject_name: true, focus: true, subject: { select: { pillar: true } } } });
    const students = await prismaClient.student.findMany({ where: { class_id: classId, is_active: true }, select: { id: true, full_name: true, nick_name: true }, orderBy: { full_name: "asc" } });
    const rows = await prismaClient.studentReport.findMany({ where: { report_id: reportId }, select: { student_id: true, subjects: { select: { subject_id: true, texts: true } } } });
    const byStudent = new Map(rows.map((row) => [row.student_id, row]));
    return { sections, students: students.map((student) => ({ ...student, activities: Object.fromEntries(sections.map((section) => [section.subject_id, activityProgress(section.focus, textsOf(byStudent.get(student.id)?.subjects.find((entry) => entry.subject_id === section.subject_id)?.texts))])) as Record<string, Progress> })) };
  }

  // The report is ready when there are students, there are activities, and every student is done in every one.
  static async readiness(reportId: string, classId: string): Promise<{ ready: boolean; notReady: number }> {
    const { sections, students } = await MidSemesterReportService.progress(reportId, classId);
    const notReady = students.filter((student) => Object.values(student.activities).some((value) => value !== "DONE")).length;
    return { ready: students.length > 0 && sections.length > 0 && notReady === 0, notReady };
  }

  static async overview(kind: PeriodKind, classId: string, semesterId: string, principal: AuthPrincipal): Promise<MidOverviewResponse> {
    const context = await MidSemesterReportService.context(kind, classId, semesterId, principal);
    const { sections, students } = await MidSemesterReportService.progress(context.reportId, classId);
    return {
      activities: sections.filter((section) => section.subject.pillar).map((section) => ({ id: section.subject_id, name: section.subject_name, pillar: section.subject.pillar! })).sort((a, b) => a.name.localeCompare(b.name)),
      students,
    };
  }

  // One student: the activities of the report with the learning focus of the class, what is said of the student, and the photos of the Gallery.
  static async student(kind: PeriodKind, classId: string, semesterId: string, studentId: string, principal: AuthPrincipal): Promise<MidStudentReportResponse> {
    return MidSemesterReportService.compose(classId, studentId, await MidSemesterReportService.context(kind, classId, semesterId, principal), principal);
  }

  // The same for what is kept as it was (`viewer` null): nothing in it can be written.
  static async compose(classId: string, studentId: string, context: Awaited<ReturnType<typeof MidSemesterReportService.contextOf>>, viewer: AuthPrincipal | null): Promise<MidStudentReportResponse> {
    const principal = viewer;
    const student = await prismaClient.student.findFirst({ where: { id: studentId, class_id: classId, is_active: true }, select: { id: true, central_id: true, full_name: true, nick_name: true, gender: true } });
    if (!student) throw new ResponseError(404, ClassReportErrorMessage.STUDENT_NOT_IN_CLASS);
    const sections = await prismaClient.classReportSubject.findMany({ where: { report_id: context.reportId }, select: { subject_id: true, focus: true } });
    const own = await prismaClient.studentReport.findUnique({
      where: { report_id_student_id: { report_id: context.reportId, student_id: studentId } },
      select: { subjects: { select: { subject_id: true, texts: true, version: true } }, photos: { orderBy: { created_at: "asc" }, select: { id: true, original_name: true, subject_id: true, slot: true } } },
    });
    const draft = principal !== null && EDITABLE_STATUSES.includes(context.status) && principal.user.permissions.includes(Permission.REPORT_WRITE);
    const activities = context.activities
      .filter((row) => sections.some((section) => section.subject_id === row.subject.id))
      .map((row): MidStudentActivityResponse & { pillar: ReportPillar } => {
        const entry = own?.subjects.find((item) => item.subject_id === row.subject.id);
        return {
          pillar: row.pillar,
          subject: row.subject,
          homeroom_held: row.homeroom_held,
          learning_focus: sections.find((section) => section.subject_id === row.subject.id)!.focus,
          ...textsOf(entry?.texts),
          version: entry?.version ?? 0,
          can_write: draft && row.pillar !== ReportPillar.PASSION && row.writers.some((writer) => writer.person_id === principal!.claims.sub),
          photos: (own?.photos ?? []).filter((photo) => photo.subject_id === row.subject.id).map((photo) => ({ id: photo.id, name: photo.original_name })),
        };
      })
      .sort((a, b) => a.subject.name.localeCompare(b.subject.name));
    const meta = await reportSheetMeta(prismaClient, studentId);
    const measures = await StudentHealthService.measures(student.central_id);
    const attendance = await StudentHealthService.attendance(studentId, context.semester.start_date, context.semester.period_end);
    const health: MidHealthResponse = {
      height_cm: measures?.height_cm ?? null,
      weight_kg: measures?.weight_kg ?? null,
      bmi: StudentHealthService.bmi(measures?.height_cm ?? null, measures?.weight_kg ?? null),
      measures_known: measures !== null,
      attendance,
      vaccines: measures?.vaccines ?? VACCINES.map((vaccine_type) => ({ vaccine_type, received: false })),
      health_info: measures?.health_info ?? "",
      dietary_habits: measures?.dietary_habits ?? "",
    };
    const slotPhoto = (slot: ReportPhotoSlot) => {
      const found = (own?.photos ?? []).find((photo) => photo.slot === slot);
      return found ? { id: found.id, name: found.original_name } : null;
    };
    const { central_id: _centralId, ...person } = student;
    return {
      student: person,
      class_label: meta.class_label,
      grade_id: meta.grade_id,
      student_words: await reportPeople(prismaClient, studentId),
      semester: { id: context.semester.id, name: context.semester.name, position: context.semester.position, kind: context.kind },
      status: context.status,
      can_write: draft,
      health,
      formal_photo: slotPhoto(ReportPhotoSlot.FORMAL),
      main_photo: slotPhoto(ReportPhotoSlot.SIGNATURE),
      mtss: await MidSemesterMtssService.forStudent(studentId),
      can_write_main_photo: draft && (await ClassAccessService.isHomeroom(classId, principal!)),
      pillars: groupByPillar(activities).map((group) => ({ pillar: group.pillar, activities: group.activities.map(({ pillar: _pillar, ...rest }) => rest) })),
    };
  }

  // What the teacher of an activity says of one student, while the report is a draft.
  static async saveStudent(kind: PeriodKind, classId: string, semesterId: string, studentId: string, subjectId: string, request: SaveMidStudentRequest, principal: AuthPrincipal): Promise<MidStudentReportResponse> {
    const context = await MidSemesterReportService.context(kind, classId, semesterId, principal);
    MidSemesterReportService.assertWriter(context.writers.get(subjectId), principal);
    // Passion is written by the mentor of the room of the student, not by the teachers of the class.
    if (context.activities.find((row) => row.subject.id === subjectId)?.pillar === ReportPillar.PASSION) throw new ResponseError(403, MidSemesterErrorMessage.NOT_ACTIVITY_WRITER);
    const student = await prismaClient.student.findFirst({ where: { id: studentId, class_id: classId, is_active: true }, select: { id: true } });
    if (!student) throw new ResponseError(404, ClassReportErrorMessage.STUDENT_NOT_IN_CLASS);
    await MidSemesterReportService.writeStudent(context.reportId, studentId, subjectId, request, principal.user.id);
    return MidSemesterReportService.student(kind, classId, semesterId, studentId, principal);
  }

  // Texts put into the students of the class at once, for the activities the person writes; a text still empty is filled and none is replaced.
  static async fill(kind: PeriodKind, classId: string, semesterId: string, request: PeriodFillRequest, principal: AuthPrincipal): Promise<ReportFillResponse> {
    const context = await MidSemesterReportService.context(kind, classId, semesterId, principal);
    if (!principal.user.permissions.includes(Permission.REPORT_WRITE)) throw new ResponseError(403, MidSemesterErrorMessage.NOT_ACTIVITY_WRITER);
    if (!EDITABLE_STATUSES.includes(context.status)) throw new ResponseError(409, ClassReportErrorMessage.NOT_EDITABLE);
    const students = new Set((await prismaClient.student.findMany({ where: { class_id: classId, is_active: true }, select: { id: true } })).map((row) => row.id));
    const tally = new FillTally();
    const allowed: PeriodFillRequest["entries"] = [];
    for (const entry of request.entries) {
      const activity = context.activities.find((row) => row.subject.id === entry.subject_id);
      const max = entry.field === PeriodFillField.CLOSING ? LIMITS.REPORT_CLOSING_MAX : LIMITS.REPORT_TEXT_MAX;
      if (!students.has(entry.student_id)) tally.skip(ReportFillSkip.UNKNOWN_STUDENT);
      else if (!activity) tally.skip(ReportFillSkip.UNKNOWN_SUBJECT);
      else if (activity.pillar === ReportPillar.PASSION || !context.writers.get(entry.subject_id)?.includes(principal.claims.sub)) tally.skip(ReportFillSkip.NOT_WRITER);
      else if (entry.text.length > max) tally.skip(ReportFillSkip.TOO_LONG);
      else allowed.push(entry);
    }
    for (const [key, entries] of groupBy(allowed, (entry) => `${entry.student_id}:${entry.subject_id}`)) {
      tally.add(await MidSemesterReportService.fillStudent(context.reportId, entries[0]!.student_id, entries[0]!.subject_id, entries, principal.user.id));
      void key;
    }
    return tally.result();
  }

  private static async fillStudent(reportId: string, studentId: string, subjectId: string, entries: PeriodFillRequest["entries"], userId: string): Promise<{ filled: number; skipped: ReportFillSkip[] }> {
    return serializable(async (tx) => {
      const report = await tx.classReport.findUniqueOrThrow({ where: { id: reportId }, select: { status: true } });
      if (!EDITABLE_STATUSES.includes(report.status)) throw new ResponseError(409, ClassReportErrorMessage.NOT_EDITABLE);
      const section = await tx.classReportSubject.findUnique({ where: { report_id_subject_id: { report_id: reportId, subject_id: subjectId } }, select: { id: true } });
      if (!section) throw new ResponseError(404, MidSemesterErrorMessage.ACTIVITY_NOT_FOUND);
      const found = await tx.studentReport.findUnique({ where: { report_id_student_id: { report_id: reportId, student_id: studentId } }, select: { id: true } });
      const row = found ?? (await tx.studentReport.create({ data: { report_id: reportId, student_id: studentId, version: 0 }, select: { id: true } }));
      const current = await tx.studentReportSubject.findUnique({ where: { student_report_id_subject_id: { student_report_id: row.id, subject_id: subjectId } }, select: { id: true, texts: true } });
      const texts = textsOf(current?.texts);
      const skipped: ReportFillSkip[] = [];
      let filled = 0;
      for (const entry of entries) {
        if (texts[entry.field].trim() !== "") skipped.push(ReportFillSkip.ALREADY_WRITTEN);
        else {
          texts[entry.field] = entry.text;
          filled += 1;
        }
      }
      if (filled > 0) {
        if (current) await tx.studentReportSubject.update({ where: { id: current.id }, data: { texts, version: { increment: 1 }, updated_by_id: userId } });
        else await tx.studentReportSubject.create({ data: { student_report_id: row.id, subject_id: subjectId, texts, version: 1, updated_by_id: userId } });
      }
      return { filled, skipped };
    });
  }

  // The write itself, after the caller has decided who may.
  static async writeStudent(reportId: string, studentId: string, subjectId: string, request: SaveMidStudentRequest, userId: string) {
    const { expected_version: expected, ...texts } = request;
    await serializable(async (tx) => {
      const report = await tx.classReport.findUniqueOrThrow({ where: { id: reportId }, select: { status: true } });
      if (!EDITABLE_STATUSES.includes(report.status)) throw new ResponseError(409, ClassReportErrorMessage.NOT_EDITABLE);
      const section = await tx.classReportSubject.findUnique({ where: { report_id_subject_id: { report_id: reportId, subject_id: subjectId } }, select: { id: true } });
      if (!section) throw new ResponseError(404, MidSemesterErrorMessage.ACTIVITY_NOT_FOUND);
      const found = await tx.studentReport.findUnique({ where: { report_id_student_id: { report_id: reportId, student_id: studentId } }, select: { id: true } });
      const row = found ?? (await tx.studentReport.create({ data: { report_id: reportId, student_id: studentId, version: 0 }, select: { id: true } }));
      const current = await tx.studentReportSubject.findUnique({ where: { student_report_id_subject_id: { student_report_id: row.id, subject_id: subjectId } }, select: { id: true, version: true } });
      if ((current?.version ?? 0) !== expected) throw new ResponseError(409, ClassReportErrorMessage.VERSION_CONFLICT);
      if (current) await tx.studentReportSubject.update({ where: { id: current.id }, data: { texts, version: { increment: 1 }, updated_by_id: userId } });
      else await tx.studentReportSubject.create({ data: { student_report_id: row.id, subject_id: subjectId, texts, version: 1, updated_by_id: userId } });
    });
  }
}
