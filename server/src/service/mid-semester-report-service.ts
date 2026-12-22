import { photosOpen, PERIOD_KIND, type PeriodKind, MID_REQUIRED_TEXTS, MID_TEXT_FIELDS, VACCINES, MidSemesterErrorMessage, REPORT_PILLAR_ORDER, ReportProgress, EDITABLE_STATUSES, ClassReportErrorMessage } from "../constants/class-report";
import { ClassNarrativeLock } from "./class-narrative-lock";
import { ResponseError } from "../error/response-error";
import { ReportPhotoSlot, ReportPillar } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import type { MidActivityResponse, MidHealthResponse, MidOverviewResponse, MidPillarResponse, MidSemesterReportResponse, MidStudentActivityResponse, MidStudentEventResponse, MidStudentReportResponse } from "../model/mid-semester-report-model";
import { Permission } from "../permissions";
import { formatIsoDate } from "../utils/date";
import { serializable } from "../utils/iep-transaction";
import type { SaveMidFocusRequest, SaveMidStudentRequest } from "../validation/mid-semester-report-validation";
import { ClassAccessService } from "./class-access-service";
import { ClassReportDeliveryService } from "./class-report-delivery-service";
import { ClassReportReviewService } from "./class-report-review-service";
import { ClassSubjectService } from "./class-subject-service";
import { reportPeople, reportSheetMeta } from "./iep-report-query";
import { MidSemesterMtssService } from "./mid-semester-mtss-service";
import { StudentHealthService } from "./student-health-service";
import { StudentHealthRecordService } from "./student-health-record-service";
import { ClassNarrativeService } from "./class-narrative-service";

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

const groupByPillar = <T extends { pillar: ReportPillar | null }>(items: readonly T[]): MidPillarResponse<T>[] =>
  [...REPORT_PILLAR_ORDER, null].flatMap((pillar) => {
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

  // Both the report page and the narrative can open the report at the same time. Create its sections before either reader asks for the context.
  private static async ensure(kind: PeriodKind, classId: string, semesterId: string, principal: AuthPrincipal) {
    const semester = await MidSemesterReportService.semesterOf(kind, classId, semesterId);
    const activities = await MidSemesterReportService.activitiesOf(classId);
    await prismaClient.$transaction(async (tx) => {
      // Opened by several readers at once: ON CONFLICT DO NOTHING makes the report once, where an upsert would make the others fail.
      await tx.classReport.createMany({ data: [{ kind, class_id: classId, month: semester.start_date, semester_id: semester.id, created_by_id: principal.user.id }], skipDuplicates: true });
      const report = await tx.classReport.findUniqueOrThrow({ where: { class_id_kind_month: { kind, class_id: classId, month: semester.start_date } }, select: { id: true } });
      const have = new Set((await tx.classReportSubject.findMany({ where: { report_id: report.id }, select: { subject_id: true } })).map((row) => row.subject_id));
      const missing = activities.filter((row) => !have.has(row.subject.id));
      if (missing.length > 0) await tx.classReportSubject.createMany({ data: missing.map((row) => ({ report_id: report.id, subject_id: row.subject.id, subject_name: row.subject.name, scale: row.scale })), skipDuplicates: true });
    });
  }

  // Every Central subject of the class is an activity. Pillar is presentation metadata only.
  private static async activitiesOf(classId: string) {
    const subjects = await ClassSubjectService.compose(classId);
    const placed = await prismaClient.subject.findMany({ where: { id: { in: subjects.map((row) => row.subject.id) } }, select: { id: true, pillar: true } });
    const pillars = new Map(placed.map((row) => [row.id, row.pillar]));
    return subjects.map((row) => ({ ...row, pillar: pillars.get(row.subject.id) ?? null }));
  }

  // The report, made the first time it is asked for with a section for each activity, and a section added for an activity that came into the class since.
  static async get(kind: PeriodKind, classId: string, semesterId: string, principal: AuthPrincipal): Promise<MidSemesterReportResponse> {
    await ClassAccessService.assertActiveClass(classId);
    await ClassAccessService.assertCanSee(classId, principal);
    await MidSemesterReportService.ensure(kind, classId, semesterId, principal);
    return MidSemesterReportService.read(kind, classId, semesterId, principal);
  }

  // The learning focus of an activity, written by the teacher of the activity in the class while the report is a draft.
  static async saveFocus(kind: PeriodKind, classId: string, semesterId: string, subjectId: string, request: SaveMidFocusRequest, principal: AuthPrincipal): Promise<MidSemesterReportResponse> {
    const context = await MidSemesterReportService.context(kind, classId, semesterId, principal);
    MidSemesterReportService.assertWriter(context.writers.get(subjectId), principal);
    await serializable(async (tx) => {
      const report = await tx.classReport.findUniqueOrThrow({ where: { id: context.reportId }, select: { status: true } });
      if (!EDITABLE_STATUSES.includes(report.status)) throw new ResponseError(409, ClassReportErrorMessage.NOT_EDITABLE);
      const section = await tx.classReportSubject.findUnique({ where: { report_id_subject_id: { report_id: context.reportId, subject_id: subjectId } }, select: { id: true, version: true, focus: true } });
      if (!section) throw new ResponseError(404, MidSemesterErrorMessage.ACTIVITY_NOT_FOUND);
      if (section.version !== request.expected_version) throw new ResponseError(409, ClassReportErrorMessage.VERSION_CONFLICT);
      if (await ClassNarrativeLock.subjectLocked(tx, context.reportId, subjectId)) ClassNarrativeLock.assertSame({ focus: section.focus }, { focus: request.learning_focus }, ["focus"]);
      await tx.classReportSubject.update({ where: { id: section.id }, data: { focus: request.learning_focus, version: { increment: 1 }, updated_by_id: principal.user.id } });
    });
    return MidSemesterReportService.read(kind, classId, semesterId, principal);
  }

  // Who may write which activity, and the report they are in. 404 when the report was never opened.
  static async context(kind: PeriodKind, classId: string, semesterId: string, principal: AuthPrincipal) {
    await ClassAccessService.assertActiveClass(classId);
    await ClassAccessService.assertCanSee(classId, principal);
    await MidSemesterReportService.ensure(kind, classId, semesterId, principal);
    return MidSemesterReportService.contextOf(kind, classId, semesterId);
  }

  // The same without asking who is looking: for what is kept as it was, such as the copy a guardian reads.
  static async contextOf(kind: PeriodKind, classId: string, semesterId: string) {
    const semester = await MidSemesterReportService.semesterOf(kind, classId, semesterId);
    const report = await prismaClient.classReport.findUnique({ where: { class_id_kind_month: { kind, class_id: classId, month: semester.start_date } }, select: { id: true, status: true, version: true, delivery_state: true } });
    if (!report) throw new ResponseError(404, MidSemesterErrorMessage.ACTIVITY_NOT_FOUND);
    const activities = await MidSemesterReportService.activitiesOf(classId);
    return { kind, reportId: report.id, status: report.status, delivery_state: report.delivery_state, version: report.version, photosOpen: photosOpen(report), semester, activities, writers: new Map(activities.map((row) => [row.subject.id, row.writers.map((writer) => writer.person_id)])) };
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
    const activities: (MidActivityResponse & { pillar: ReportPillar | null })[] = context.activities
      .filter((row) => sections.has(row.subject.id))
      .map((row) => ({ pillar: row.pillar, subject: row.subject, learning_focus: sections.get(row.subject.id)!.focus, version: sections.get(row.subject.id)!.version, source: row.source, writers: row.writers, homeroom_held: row.homeroom_held, can_write: editable && permissions.includes(Permission.REPORT_WRITE) && row.writers.some((writer) => writer.person_id === principal.claims.sub) }))
      .sort((a, b) => a.subject.name.localeCompare(b.subject.name));
    const sending = await ClassReportDeliveryService.responseOf(report, classId, principal);
    return {
      id: report.id,
      class: report.class,
      semester: { id: context.semester.id, name: context.semester.name, position: context.semester.position, start_date: formatIsoDate(context.semester.start_date), mid_date: formatIsoDate(context.semester.period_end), period_end: formatIsoDate(context.semester.period_end), kind: context.kind },
      status: report.status,
      version: report.version,
      pillars: groupByPillar(activities).map((group) => ({ pillar: group.pillar, activities: group.activities.map(({ pillar: _pillar, ...rest }) => rest) })),
      reviews: await ClassReportReviewService.reviews(report.id),
      delivery: sending.delivery,
      can_resend: sending.canResend,
    };
  }

  // How far every active student of the class is in every activity of the report.
  static async progress(reportId: string, classId: string) {
    const sections = await prismaClient.classReportSubject.findMany({ where: { report_id: reportId }, select: { subject_id: true, subject_name: true, focus: true, subject: { select: { pillar: true } } } });
    const students = await prismaClient.student.findMany({ where: { class_id: classId, is_active: true }, select: { id: true, nis: true, full_name: true, nick_name: true }, orderBy: { full_name: "asc" } });
    const rows = await prismaClient.studentReport.findMany({ where: { report_id: reportId }, select: { student_id: true, subjects: { select: { subject_id: true, texts: true } } } });
    const byStudent = new Map(rows.map((row) => [row.student_id, row]));
    return { sections, students: students.map((student) => ({ ...student, activities: Object.fromEntries(sections.map((section) => [section.subject_id, activityProgress(section.focus, textsOf(byStudent.get(student.id)?.subjects.find((entry) => entry.subject_id === section.subject_id)?.texts))])) as Record<string, Progress> })) };
  }

  static async overview(kind: PeriodKind, classId: string, semesterId: string, principal: AuthPrincipal): Promise<MidOverviewResponse> {
    const context = await MidSemesterReportService.context(kind, classId, semesterId, principal);
    const { sections, students } = await MidSemesterReportService.progress(context.reportId, classId);
    const rows = await prismaClient.classReportPhoto.findMany({ where: { student_report: { report_id: context.reportId } }, select: { subject_id: true, event_id: true, slot: true, student_report: { select: { student_id: true } } } });
    const photos = new Map<string, { formal: boolean; signature: boolean; gallery: Record<string, number> }>();
    for (const row of rows) {
      const own = photos.get(row.student_report.student_id) ?? { formal: false, signature: false, gallery: {} };
      if (row.slot === "FORMAL") own.formal = true;
      else if (row.slot === "SIGNATURE") own.signature = true;
      else if (row.subject_id ?? row.event_id) own.gallery[(row.subject_id ?? row.event_id)!] = (own.gallery[(row.subject_id ?? row.event_id)!] ?? 0) + 1;
      photos.set(row.student_report.student_id, own);
    }
    return {
      can_add_photos: context.photosOpen && principal.user.permissions.includes(Permission.REPORT_WRITE) && (await ClassAccessService.isHomeroom(classId, principal)),
      activities: sections.map((section) => ({ id: section.subject_id, name: section.subject_name, pillar: section.subject.pillar })).sort((a, b) => a.name.localeCompare(b.name)),
      events: await prismaClient.classNarrativeEvent.findMany({ where: { narrative: { class_id: classId, kind: context.kind, semester_id: context.semester.id } }, orderBy: { position: "asc" }, select: { id: true, title: true } }),
      students: students.map((student) => ({ ...student, photos: photos.get(student.id) ?? { formal: false, signature: false, gallery: {} } })),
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
      select: { subjects: { select: { subject_id: true, focus: true, texts: true, version: true } }, events: { orderBy: { position: "asc" }, select: { event_id: true, title: true, text: true } }, photos: { orderBy: { created_at: "asc" }, select: { id: true, original_name: true, subject_id: true, event_id: true, slot: true } } },
    });
    // Staff read the live narrative during writing and editor review. Guardian publications use the kept student snapshot below.
    const narrative = principal
      ? await prismaClient.classNarrative.findUnique({ where: { class_id_kind_month: { class_id: classId, kind: context.kind, month: context.semester.start_date } }, select: { id: true } })
      : null;
    const preview = narrative
      ? await ClassNarrativeService.previewStudent(narrative.id, studentId, context.semester.name, "")
      : null;
    const draft = principal !== null && EDITABLE_STATUSES.includes(context.status) && principal.user.permissions.includes(Permission.REPORT_WRITE);
    const activities = context.activities
      .filter((row) => sections.some((section) => section.subject_id === row.subject.id))
      .map((row): MidStudentActivityResponse & { pillar: ReportPillar | null } => {
        const entry = own?.subjects.find((item) => item.subject_id === row.subject.id);
        const narrativeText = preview?.perSubject.get(row.subject.id);
        return {
          pillar: row.pillar,
          subject: row.subject,
          homeroom_held: row.homeroom_held,
          learning_focus: preview?.focus.has(row.subject.id)
            ? preview.focus.get(row.subject.id)!
            : entry?.focus || sections.find((section) => section.subject_id === row.subject.id)!.focus,
          ...textsOf(entry?.texts),
          ...(narrativeText ?? {}),
          version: entry?.version ?? 0,
          can_write: draft && row.writers.some((writer) => writer.person_id === principal!.claims.sub),
          photos: (own?.photos ?? []).filter((photo) => photo.subject_id === row.subject.id).map((photo) => ({ id: photo.id, name: photo.original_name })),
        };
      })
      .sort((a, b) => a.subject.name.localeCompare(b.subject.name));
    const meta = await reportSheetMeta(prismaClient, studentId);
    // The photos of the homeroom teacher (the cover, the Life page, the Galleries of the events) stay open after approval until the report is sent: the Final Check asks for them.
    const homeroom = principal !== null && context.photosOpen && principal.user.permissions.includes(Permission.REPORT_WRITE) && (await ClassAccessService.isHomeroom(classId, principal));
    // The health the report keeps, taken from Central the first time; the measures of the other reports of the year beside it.
    const measures = await StudentHealthRecordService.of(student, context.semester.id, context.kind);
    const attendance = await StudentHealthService.attendance(studentId, context.semester.start_date, context.semester.period_end);
    const health: MidHealthResponse = {
      height_cm: measures?.height_cm ?? null,
      weight_kg: measures?.weight_kg ?? null,
      bmi: measures?.bmi ?? StudentHealthService.bmi(measures?.height_cm ?? null, measures?.weight_kg ?? null),
      measures_known: measures !== null,
      attendance,
      vaccines: measures?.vaccines ?? VACCINES.map((vaccine_type) => ({ vaccine_type, received: false })),
      health_info: measures?.health_info ?? "",
      dietary_habits: measures?.dietary_habits ?? "",
      version: measures?.version ?? 0,
      taken_at: measures?.taken_at.toISOString() ?? null,
      central_updated_at: measures?.central_updated_at?.toISOString() ?? null,
      can_refresh: draft && homeroom,
      history: await StudentHealthRecordService.history(studentId, context.semester.id, context.kind),
    };
    const slotPhoto = (slot: ReportPhotoSlot) => {
      const found = (own?.photos ?? []).find((photo) => photo.slot === slot);
      return found ? { id: found.id, name: found.original_name } : null;
    };
    const keptEvents = await MidSemesterReportService.eventsOf(classId, context, own, viewer === null, homeroom);
    const previewEvents = new Map((preview?.events ?? []).map((event) => [event.id, event.text]));
    const events = keptEvents.map((event) => ({ ...event, text: previewEvents.get(event.id) ?? event.text }));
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
      can_write_main_photo: homeroom,
      pillars: groupByPillar(activities).map((group) => ({ pillar: group.pillar, activities: group.activities.map(({ pillar: _pillar, ...rest }) => rest) })),
      events,
    };
  }

  // Excellence: the events of the narrative of the report, with the words the report keeps for the student once the narrative is approved, and the student's
  // Gallery in each. What is kept as it was has only the events the report kept.
  private static async eventsOf(
    classId: string,
    context: { kind: PeriodKind; semester: { id: string } },
    own: { events: { event_id: string | null; title: string; text: string }[]; photos: { id: string; original_name: string; event_id: string | null }[] } | null,
    kept: boolean,
    canWrite: boolean,
  ): Promise<MidStudentEventResponse[]> {
    const photosOf = (eventId: string | null) => (eventId === null ? [] : (own?.photos ?? []).filter((photo) => photo.event_id === eventId).map((photo) => ({ id: photo.id, name: photo.original_name })));
    const copies = own?.events ?? [];
    if (kept) return copies.map((copy, index) => ({ id: copy.event_id ?? `kept-${index}`, title: copy.title, text: copy.text, photos: photosOf(copy.event_id), can_write: false }));
    const live = await prismaClient.classNarrativeEvent.findMany({ where: { narrative: { class_id: classId, kind: context.kind, semester_id: context.semester.id } }, orderBy: { position: "asc" }, select: { id: true, title: true } });
    return live.map((event) => {
      const copy = copies.find((row) => row.event_id === event.id);
      return { id: event.id, title: copy?.title ?? event.title, text: copy?.text ?? "", photos: photosOf(event.id), can_write: canWrite };
    });
  }

  // What the teacher of an activity says of one student, while the report is a draft.
  static async saveStudent(kind: PeriodKind, classId: string, semesterId: string, studentId: string, subjectId: string, request: SaveMidStudentRequest, principal: AuthPrincipal): Promise<MidStudentReportResponse> {
    const context = await MidSemesterReportService.context(kind, classId, semesterId, principal);
    MidSemesterReportService.assertWriter(context.writers.get(subjectId), principal);
    const student = await prismaClient.student.findFirst({ where: { id: studentId, class_id: classId, is_active: true }, select: { id: true } });
    if (!student) throw new ResponseError(404, ClassReportErrorMessage.STUDENT_NOT_IN_CLASS);
    await MidSemesterReportService.writeStudent(context.reportId, studentId, subjectId, request, principal.user.id);
    return MidSemesterReportService.student(kind, classId, semesterId, studentId, principal);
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
      const current = await tx.studentReportSubject.findUnique({ where: { student_report_id_subject_id: { student_report_id: row.id, subject_id: subjectId } }, select: { id: true, version: true, texts: true } });
      if ((current?.version ?? 0) !== expected) throw new ResponseError(409, ClassReportErrorMessage.VERSION_CONFLICT);
      if (await ClassNarrativeLock.subjectLocked(tx, reportId, subjectId)) ClassNarrativeLock.assertSame((current?.texts ?? {}) as Record<string, string>, texts as Record<string, string>, Object.keys(texts));
      if (current) await tx.studentReportSubject.update({ where: { id: current.id }, data: { texts, version: { increment: 1 }, updated_by_id: userId } });
      else await tx.studentReportSubject.create({ data: { student_report_id: row.id, subject_id: subjectId, texts, version: 1, updated_by_id: userId } });
    });
  }
}
