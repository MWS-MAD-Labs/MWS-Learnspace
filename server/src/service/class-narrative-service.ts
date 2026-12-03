import { doneProblems } from "./class-narrative-done";
import type { ReportObjective } from "../model/class-report-model";
import { ClassReportCommand, ClassReportErrorMessage, ClassReportStatus, EDITABLE_STATUSES, type PeriodKind } from "../constants/class-report";
import { ClassNarrativeErrorMessage, NarrativePart } from "../constants/class-narrative";
import { SCHOOL_TIME_ZONE } from "../constants/attendance";
import { AuthErrorMessage } from "../constants/auth";
import { LIMITS } from "../constants/limits";
import { ResponseError } from "../error/response-error";
import { ClassNarrativeDecision, ClassNarrativeStatus, ClassReportDecision, ClassReportKind, ReportPillar, TeacherRole } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import type { ClassNarrativeResponse, NarrativeApplyResponse, NarrativeGroupResponse, NarrativeReviewResponse } from "../model/class-narrative-model";
import { Permission } from "../permissions";
import { formatIsoDate, todayIn } from "../utils/date";
import { fillTokens, tokenValues, type TokenValues } from "../utils/narrative-tokens";
import { serializable } from "../utils/iep-transaction";
import type { DecideNarrativeRequest, SaveNarrativeSubjectRequest,  } from "../validation/class-narrative-validation";
import { ClassAccessService } from "./class-access-service";
import { ClassReportDeliveryService } from "./class-report-delivery-service";
import { reportPeople, reportSheetMeta } from "./iep-report-query";
import { MidSemesterReportService } from "./mid-semester-report-service";
import { StudentReportService } from "./student-report-service";

const monthStart = (month: string) => new Date(`${month}-01T00:00:00.000Z`);
const WRITABLE: ClassNarrativeStatus[] = [ClassNarrativeStatus.DRAFT, ClassNarrativeStatus.REVISION_REQUESTED];
const HOMEROOM_PARTS = [NarrativePart.AREAS_OF_GROWTH, NarrativePart.GOALS_NEXT_MONTH, NarrativePart.CLASSROOM_SUPPORT, NarrativePart.PARENTAL_SUPPORT, NarrativePart.CLOSING] as const;
const PERIOD_PARTS = [NarrativePart.ACCOMPLISHMENTS, NarrativePart.AREAS_OF_GROWTH, NarrativePart.CLASSROOM_SUPPORT, NarrativePart.PARENTAL_SUPPORT, NarrativePart.CLOSING] as const;
const partMax = (part: NarrativePart) => (part === NarrativePart.CLOSING ? LIMITS.REPORT_CLOSING_MAX : LIMITS.REPORT_TEXT_MAX);
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const monthLabel = (month: string) => `${MONTH_NAMES[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;

type Texts = Partial<Record<NarrativePart, string>>;

// Which narrative: of a month for the monthly report, of a semester for the Mid Semester and the Semester report.
export type NarrativeTarget = { kind: ClassReportKind; classId: string; key: string };
export const isPeriod = (kind: ClassReportKind) => kind !== ClassReportKind.MONTHLY;

// The report behind a narrative, as far as the narrative needs it: its status, who writes each subject, the homeroom teachers, the subjects, and when the report goes out.
export type NarrativeContext = {
  kind: ClassReportKind;
  classId: string;
  reportId: string;
  status: ClassReportStatus;
  writers: Map<string, string[]>;
  // The same writers with their names, for the card of the subject.
  names: Map<string, { person_id: string; name: string }[]>;
  homeroom: string[];
  sections: { subject_id: string; subject_name: string; homeroom_held: boolean }[];
  monthKey: Date;
  semesterId: string | null;
  period: string;
  schedule: (today: string) => object;
};

// The parts a subject writes. A monthly subject the homeroom teacher does not hold writes only the accomplishments; for the Mid Semester and the Semester report
// every activity has the five texts, with no goals for next month.
export const partsFor = (kind: ClassReportKind, homeroomHeld: boolean): readonly NarrativePart[] =>
  isPeriod(kind) ? PERIOD_PARTS : homeroomHeld ? [NarrativePart.ACCOMPLISHMENTS, ...HOMEROOM_PARTS] : [NarrativePart.ACCOMPLISHMENTS];

// The narrative of a class for a month or a semester, written before the reports: each subject writes what it taught and the words for each group of students,
// an editor (the coordinator) checks it, and when it is approved the words are put into the report of every student and the report is scheduled for the guardians.
// The parts written for one student on their own (with a reason) are kept when it is approved again.
export class ClassNarrativeService {
  static async get(target: NarrativeTarget, principal: AuthPrincipal): Promise<ClassNarrativeResponse> {
    const context = await ClassNarrativeService.context(target, principal);
    const narrative = await prismaClient.classNarrative.findUnique({ where: ClassNarrativeService.where(context), select: { id: true, status: true, version: true } });
    const report = await prismaClient.classReport.findUnique({ where: ClassNarrativeService.where(context), select: { delivery_state: true, send_on: true, delivery_note: true } });
    const stored = narrative ? await prismaClient.classNarrativeSubject.findMany({ where: { narrative_id: narrative.id }, select: { subject_id: true, focus: true, objectives: true, version: true, done_at: true } }) : [];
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
        objectives: (own?.objectives ?? []) as unknown as ReportObjective[],
        version: own?.version ?? 0,
        done: own?.done_at != null,
        can_reopen: own?.done_at != null && (status === ClassNarrativeStatus.EDITOR_REVIEW || writable) && permissions.includes(Permission.REPORT_WRITE) && (context.writers.get(section.subject_id) ?? []).includes(principal.claims.sub),
        has_writer: (context.writers.get(section.subject_id) ?? []).length > 0,
        writers: context.names.get(section.subject_id) ?? [],
        can_write: writable && permissions.includes(Permission.REPORT_WRITE) && (context.writers.get(section.subject_id) ?? []).includes(principal.claims.sub),
        groups: groups
          .filter((group) => group.subject_id === section.subject_id)
          .map((group): NarrativeGroupResponse => ({ level: group.level, is_rest: group.is_rest, student_ids: members.filter((member) => member.group_id === group.id).map((member) => member.student_id), texts: group.texts as Texts })),
      };
    });
    return {
      status,
      version: narrative?.version ?? 0,
      subjects,
      can_decide: status === ClassNarrativeStatus.EDITOR_REVIEW && permissions.includes(Permission.REPORT_MANAGE),
      delivery: report ? { state: report.delivery_state, send_on: report.send_on ? formatIsoDate(report.send_on) : null, note: report.delivery_note } : null,
    };
  }

  // What one subject writes: its focus and its groups. Whoever writes the subject may; what was there is replaced, and a stale version is refused.
  static async saveSubject(target: NarrativeTarget, subjectId: string, request: SaveNarrativeSubjectRequest, principal: AuthPrincipal): Promise<ClassNarrativeResponse> {
    const context = await ClassNarrativeService.context(target, principal);
    const section = context.sections.find((row) => row.subject_id === subjectId);
    if (!section) throw new ResponseError(404, ClassReportErrorMessage.SECTION_NOT_FOUND);
    if (!principal.user.permissions.includes(Permission.REPORT_WRITE) || !(context.writers.get(subjectId) ?? []).includes(principal.claims.sub)) throw new ResponseError(403, ClassReportErrorMessage.NOT_WRITER);
    if (isPeriod(context.kind) && request.objectives.length > 0) throw new ResponseError(400, ClassNarrativeErrorMessage.FROM_NARRATIVE);
    const given = request.objectives.flatMap((objective) => (objective.id === undefined ? [] : [objective.id]));
    if (new Set(given).size !== given.length) throw new ResponseError(400, ClassReportErrorMessage.OBJECTIVE_REPEATED);
    const objectives: ReportObjective[] = request.objectives.map((objective) => ({ id: objective.id ?? crypto.randomUUID(), text: objective.text }));
    const allowed = partsFor(context.kind, section.homeroom_held);
    if (request.groups.some((group) => Object.keys(group.texts).some((part) => !allowed.includes(part as NarrativePart)))) throw new ResponseError(400, ClassNarrativeErrorMessage.PART_NOT_FOR_SUBJECT);
    const named = request.groups.flatMap((group) => group.student_ids);
    const found = await prismaClient.student.count({ where: { id: { in: named }, class_id: target.classId, is_active: true } });
    if (found !== named.length) throw new ResponseError(400, ClassNarrativeErrorMessage.UNKNOWN_STUDENT);
    await serializable(async (tx) => {
      const where = ClassNarrativeService.where(context);
      const narrative =
        (await tx.classNarrative.findUnique({ where, select: { id: true, status: true } })) ??
        (await tx.classNarrative.create({ data: { class_id: context.classId, kind: context.kind, month: context.monthKey, semester_id: context.semesterId, created_by_id: principal.user.id }, select: { id: true, status: true } }));
      if (!WRITABLE.includes(narrative.status)) throw new ResponseError(409, ClassNarrativeErrorMessage.NOT_EDITABLE);
      const current = await tx.classNarrativeSubject.findUnique({ where: { narrative_id_subject_id: { narrative_id: narrative.id, subject_id: subjectId } }, select: { id: true, version: true, done_at: true } });
      if ((current?.version ?? 0) !== request.expected_version) throw new ResponseError(409, ClassReportErrorMessage.VERSION_CONFLICT);
      if (current?.done_at) throw new ResponseError(409, ClassNarrativeErrorMessage.SUBJECT_DONE);
      if (current) await tx.classNarrativeSubject.update({ where: { id: current.id }, data: { focus: request.focus, objectives, version: { increment: 1 }, updated_by_id: principal.user.id } });
      else await tx.classNarrativeSubject.create({ data: { narrative_id: narrative.id, subject_id: subjectId, focus: request.focus, objectives, version: 1, updated_by_id: principal.user.id } });
      await tx.classNarrativeGroup.deleteMany({ where: { narrative_id: narrative.id, subject_id: subjectId } });
      for (const group of request.groups) {
        const created = await tx.classNarrativeGroup.create({ data: { narrative_id: narrative.id, subject_id: subjectId, level: group.level, is_rest: group.is_rest, texts: group.texts, updated_by_id: principal.user.id }, select: { id: true } });
        if (group.student_ids.length > 0) await tx.classNarrativeMember.createMany({ data: group.student_ids.map((studentId) => ({ narrative_id: narrative.id, group_id: created.id, subject_id: subjectId, student_id: studentId })) });
      }
    });
    return ClassNarrativeService.get(target, principal);
  }

  // The writer says the subject is finished. When every subject that has a writer is, the narrative goes to the editor by itself.
  static async markDone(target: NarrativeTarget, subjectId: string, principal: AuthPrincipal): Promise<ClassNarrativeResponse> {
    const context = await ClassNarrativeService.writerContext(target, subjectId, principal);
    await serializable(async (tx) => {
      const narrative = await tx.classNarrative.findUnique({ where: ClassNarrativeService.where(context), select: { id: true, status: true, version: true } });
      if (!narrative) throw new ResponseError(404, ClassNarrativeErrorMessage.NARRATIVE_NOT_FOUND);
      if (!WRITABLE.includes(narrative.status)) throw new ResponseError(409, ClassNarrativeErrorMessage.NOT_EDITABLE);
      const own = await tx.classNarrativeSubject.findUnique({ where: { narrative_id_subject_id: { narrative_id: narrative.id, subject_id: subjectId } }, select: { id: true } });
      if (!own) throw new ResponseError(409, ClassNarrativeErrorMessage.NOT_COMPLETE);
      // Saving is free while it is a draft; marking as done needs the subject to be complete.
      const stored = await tx.classNarrativeSubject.findUniqueOrThrow({ where: { id: own.id }, select: { focus: true, objectives: true } });
      const groups = await tx.classNarrativeGroup.findMany({ where: { narrative_id: narrative.id, subject_id: subjectId }, select: { id: true, is_rest: true, texts: true } });
      const members = await tx.classNarrativeMember.findMany({ where: { narrative_id: narrative.id, subject_id: subjectId }, select: { student_id: true } });
      const students = await tx.student.count({ where: { class_id: context.classId, is_active: true } });
      const named = await tx.student.count({ where: { id: { in: members.map((member) => member.student_id) }, class_id: context.classId, is_active: true } });
      const section = context.sections.find((row) => row.subject_id === subjectId)!;
      const problems = doneProblems({ focus: stored.focus, needsObjectives: !isPeriod(context.kind), objectives: (stored.objectives as unknown as ReportObjective[]).length, parts: partsFor(context.kind, section.homeroom_held), groups: groups.map((group) => ({ is_rest: group.is_rest, texts: group.texts as Record<string, string | undefined> })), students, named });
      if (problems.length > 0) throw new ResponseError(409, ClassNarrativeErrorMessage.NOT_READY);
      await tx.classNarrativeSubject.update({ where: { id: own.id }, data: { done_at: new Date() } });
      const rows = await tx.classNarrativeSubject.findMany({ where: { narrative_id: narrative.id }, select: { subject_id: true, done_at: true } });
      const done = new Set(rows.filter((row) => row.done_at !== null).map((row) => row.subject_id));
      const needed = context.sections.filter((section) => (context.writers.get(section.subject_id) ?? []).length > 0);
      if (needed.length === 0 || needed.some((section) => !done.has(section.subject_id))) return;
      await tx.classNarrative.update({ where: { id: narrative.id }, data: { status: ClassNarrativeStatus.EDITOR_REVIEW, version: { increment: 1 } } });
      await tx.classNarrativeReview.create({ data: { narrative_id: narrative.id, decision: ClassNarrativeDecision.SUBMITTED, narrative_version: narrative.version + 1, actor_id: principal.user.id } });
    });
    return ClassNarrativeService.get(target, principal);
  }

  // The writer takes the mark away to write again, until the narrative is approved; while it waits for the editor this pulls it back.
  static async reopen(target: NarrativeTarget, subjectId: string, principal: AuthPrincipal): Promise<ClassNarrativeResponse> {
    const context = await ClassNarrativeService.writerContext(target, subjectId, principal);
    await serializable(async (tx) => {
      const narrative = await tx.classNarrative.findUnique({ where: ClassNarrativeService.where(context), select: { id: true, status: true, version: true } });
      if (!narrative) throw new ResponseError(404, ClassNarrativeErrorMessage.NARRATIVE_NOT_FOUND);
      const pulling = narrative.status === ClassNarrativeStatus.EDITOR_REVIEW;
      if (!pulling && !WRITABLE.includes(narrative.status)) throw new ResponseError(409, ClassNarrativeErrorMessage.NOT_EDITABLE);
      // Before the editor decides, a writer may pull it back: the narrative is a draft again and only this subject is open.
      if (pulling) {
        await tx.classNarrative.update({ where: { id: narrative.id }, data: { status: ClassNarrativeStatus.DRAFT, version: { increment: 1 } } });
        await tx.classNarrativeReview.create({ data: { narrative_id: narrative.id, decision: ClassNarrativeDecision.WITHDRAWN, narrative_version: narrative.version + 1, actor_id: principal.user.id } });
      }
      await tx.classNarrativeSubject.updateMany({ where: { narrative_id: narrative.id, subject_id: subjectId }, data: { done_at: null } });
    });
    return ClassNarrativeService.get(target, principal);
  }

  private static async writerContext(target: NarrativeTarget, subjectId: string, principal: AuthPrincipal) {
    const context = await ClassNarrativeService.context(target, principal);
    if (!context.sections.some((row) => row.subject_id === subjectId)) throw new ResponseError(404, ClassReportErrorMessage.SECTION_NOT_FOUND);
    if (!principal.user.permissions.includes(Permission.REPORT_WRITE) || !(context.writers.get(subjectId) ?? []).includes(principal.claims.sub)) throw new ResponseError(403, ClassReportErrorMessage.NOT_WRITER);
    return context;
  }

  // The editor approves it or sends it back with the reason. Approving puts the words into every student's report and schedules the report for the guardians.
  static async decide(target: NarrativeTarget, request: DecideNarrativeRequest, principal: AuthPrincipal): Promise<NarrativeApplyResponse | null> {
    const context = await ClassNarrativeService.context(target, principal);
    if (!principal.user.permissions.includes(Permission.REPORT_MANAGE)) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
    const narrative = await prismaClient.classNarrative.findUnique({ where: ClassNarrativeService.where(context), select: { id: true, status: true, version: true } });
    if (!narrative) throw new ResponseError(404, ClassNarrativeErrorMessage.NARRATIVE_NOT_FOUND);
    if (narrative.version !== request.expected_version) throw new ResponseError(409, ClassReportErrorMessage.VERSION_CONFLICT);
    if (narrative.status !== ClassNarrativeStatus.EDITOR_REVIEW) throw new ResponseError(409, ClassNarrativeErrorMessage.NOT_WAITING);
    const approve = request.command === ClassReportCommand.APPROVE;
    let applied: NarrativeApplyResponse | null = null;
    if (approve) {
      if (!EDITABLE_STATUSES.includes(context.status)) throw new ResponseError(409, ClassReportErrorMessage.NOT_EDITABLE);
      applied = await ClassNarrativeService.apply(narrative.id, context, principal.user.id);
    }
    await serializable(async (tx) => {
      const fresh = await tx.classNarrative.findUniqueOrThrow({ where: { id: narrative.id }, select: { status: true, version: true } });
      if (fresh.status !== ClassNarrativeStatus.EDITOR_REVIEW || fresh.version !== narrative.version) throw new ResponseError(409, ClassReportErrorMessage.VERSION_CONFLICT);
      await tx.classNarrative.update({ where: { id: narrative.id }, data: { status: approve ? ClassNarrativeStatus.APPROVED : ClassNarrativeStatus.REVISION_REQUESTED, version: { increment: 1 } } });
      // Sent back, every subject is open to write again.
      if (!approve) await tx.classNarrativeSubject.updateMany({ where: { narrative_id: narrative.id }, data: { done_at: null } });
      await tx.classNarrativeReview.create({
        data: { narrative_id: narrative.id, decision: approve ? ClassNarrativeDecision.APPROVED : ClassNarrativeDecision.REVISION_REQUESTED, comment: request.comment, narrative_version: narrative.version + 1, actor_id: principal.user.id },
      });
      if (approve) {
        const report = await tx.classReport.findUniqueOrThrow({ where: { id: context.reportId }, select: { version: true } });
        // The trail of the report names who approved it, as the delivery sends it in that name.
        await tx.classReportReview.create({ data: { report_id: context.reportId, decision: ClassReportDecision.DIRECTOR_APPROVED, comment: ClassNarrativeErrorMessage.APPROVED_FROM_NARRATIVE, report_version: report.version + 1, actor_id: principal.user.id } });
        await tx.classReport.update({ where: { id: context.reportId }, data: { status: ClassReportStatus.APPROVED, version: { increment: 1 }, ...context.schedule(todayIn(SCHOOL_TIME_ZONE)) } });
      }
    });
    return applied;
  }

  // Where every narrative of the class stands, for the pickers of the month and the semester: the month ("2026-11") of a monthly one, the semester of the others.
  static async statuses(classId: string, principal: AuthPrincipal): Promise<{ kind: ClassReportKind; key: string; status: ClassNarrativeStatus }[]> {
    await ClassAccessService.assertActiveClass(classId);
    await ClassAccessService.assertCanSee(classId, principal);
    const rows = await prismaClient.classNarrative.findMany({ where: { class_id: classId }, select: { kind: true, month: true, semester_id: true, status: true } });
    return rows.map((row) => ({ kind: row.kind, key: row.kind === ClassReportKind.MONTHLY ? formatIsoDate(row.month).slice(0, 7) : (row.semester_id ?? ""), status: row.status }));
  }

  static async reviews(target: NarrativeTarget, principal: AuthPrincipal): Promise<NarrativeReviewResponse[]> {
    const context = await ClassNarrativeService.context(target, principal);
    const narrative = await prismaClient.classNarrative.findUnique({ where: ClassNarrativeService.where(context), select: { id: true } });
    if (!narrative) return [];
    const rows = await prismaClient.classNarrativeReview.findMany({ where: { narrative_id: narrative.id }, orderBy: { created_at: "desc" }, select: { decision: true, comment: true, created_at: true, actor: { select: { full_name: true, email: true } } } });
    return rows.map((row) => ({ decision: row.decision, comment: row.comment, actor_name: row.actor.full_name ?? row.actor.email, created_at: row.created_at.toISOString() }));
  }

  static where(context: Pick<NarrativeContext, "classId" | "kind" | "monthKey">) {
    return { class_id_kind_month: { class_id: context.classId, kind: context.kind, month: context.monthKey } };
  }

  // The class must be one the person can see, and it must have its report; the subjects, the writers and the homeroom teachers are those of now.
  static async context(target: NarrativeTarget, principal: AuthPrincipal): Promise<NarrativeContext> {
    await ClassAccessService.assertActiveClass(target.classId);
    await ClassAccessService.assertCanSee(target.classId, principal);
    if (!isPeriod(target.kind)) {
      const context = await StudentReportService.open(target.classId, target.key, principal);
      const sections = await prismaClient.classReportSubject.findMany({ where: { report_id: context.reportId }, select: { subject_id: true, subject_name: true, subject: { select: { homeroom_held: true } } }, orderBy: { subject_name: "asc" } });
      return {
        kind: target.kind,
        classId: target.classId,
        reportId: context.reportId,
        status: context.status,
        writers: context.writers,
        names: context.names,
        homeroom: context.homeroom,
        sections: sections.map((row) => ({ subject_id: row.subject_id, subject_name: row.subject_name, homeroom_held: row.subject.homeroom_held })),
        monthKey: monthStart(target.key),
        semesterId: null,
        period: monthLabel(target.key),
        schedule: (today) => ClassReportDeliveryService.scheduled(target.key, today),
      };
    }
    const context = await MidSemesterReportService.context(target.kind as PeriodKind, target.classId, target.key, principal);
    const homeroom = (await prismaClient.teachingAssignment.findMany({ where: { class_id: target.classId, role: TeacherRole.HOMEROOM }, select: { member_person_id: true } })).map((row) => row.member_person_id);
    // Passion is written by the mentor of the room of the student, not by the teachers of the class.
    const writers = new Map(context.activities.map((row) => [row.subject.id, row.pillar === ReportPillar.PASSION ? [] : row.writers.map((writer) => writer.person_id)]));
    return {
      kind: target.kind,
      classId: target.classId,
      reportId: context.reportId,
      status: context.status,
      writers,
      names: new Map(context.activities.map((row) => [row.subject.id, row.pillar === ReportPillar.PASSION ? [] : row.writers.map((writer) => ({ person_id: writer.person_id, name: writer.name }))])),
      homeroom,
      sections: context.activities.map((row) => ({ subject_id: row.subject.id, subject_name: row.subject.name, homeroom_held: false })),
      monthKey: context.semester.start_date,
      semesterId: context.semester.id,
      period: context.semester.name,
      schedule: (today) => ClassReportDeliveryService.scheduledOn(formatIsoDate(context.semester.period_end), today),
    };
  }

  static async load(narrativeId: string) {
    const subjects = await prismaClient.classNarrativeSubject.findMany({ where: { narrative_id: narrativeId }, select: { subject_id: true, subject: { select: { homeroom_held: true } } } });
    const groups = await prismaClient.classNarrativeGroup.findMany({ where: { narrative_id: narrativeId }, select: { id: true, subject_id: true, is_rest: true, level: true, texts: true } });
    const members = await prismaClient.classNarrativeMember.findMany({ where: { narrative_id: narrativeId }, select: { group_id: true, student_id: true, subject_id: true } });
    return { subjects, groups, members };
  }

  // The words of the student as the tokens of a text name them.
  static async valuesOf(studentId: string, period: string): Promise<TokenValues> {
    const student = await prismaClient.student.findUniqueOrThrow({ where: { id: studentId }, select: { full_name: true } });
    const meta = await reportSheetMeta(prismaClient, studentId);
    return tokenValues({ full_name: student.full_name, class_label: meta.class_label }, await reportPeople(prismaClient, studentId), period);
  }

  // The words each subject gives a student, with the tokens put in: the group that names the student, else the group of the rest, else none. `highlights` and `home`
  // are the same words as the monthly report keeps them: the accomplishments of each subject, and the parts of the homeroom teacher from the first subject that holds them.
  static resolve(data: Awaited<ReturnType<typeof ClassNarrativeService.load>>, studentId: string, values: TokenValues) {
    const perSubject = new Map<string, Texts>();
    const highlights = new Map<string, string>();
    const home: Partial<Record<(typeof HOMEROOM_PARTS)[number], string>> = {};
    // The level of the group that reaches the student in each subject: where the student starts at each objective.
    const levels = new Map<string, number>();
    for (const subject of data.subjects) {
      const own = data.members.find((member) => member.subject_id === subject.subject_id && member.student_id === studentId);
      const group = own ? data.groups.find((row) => row.id === own.group_id) : data.groups.find((row) => row.subject_id === subject.subject_id && row.is_rest);
      if (!group) continue;
      const filled: Texts = {};
      for (const [part, text] of Object.entries(group.texts as Texts)) if (text) filled[part as NarrativePart] = fillTokens(text, values);
      perSubject.set(subject.subject_id, filled);
      levels.set(subject.subject_id, group.level);
      if (filled[NarrativePart.ACCOMPLISHMENTS]) highlights.set(subject.subject_id, filled[NarrativePart.ACCOMPLISHMENTS]);
      if (subject.subject.homeroom_held) for (const part of HOMEROOM_PARTS) if (filled[part] && home[part] === undefined) home[part] = filled[part];
    }
    return { perSubject, highlights, home, levels };
  }

  // Into the report of every student of the class; a part written for the student on its own stays.
  private static async apply(narrativeId: string, context: NarrativeContext, userId: string): Promise<NarrativeApplyResponse> {
    const data = await ClassNarrativeService.load(narrativeId);
    const students = await prismaClient.student.findMany({ where: { class_id: context.classId, is_active: true }, select: { id: true } });
    const result: NarrativeApplyResponse = { written: 0, kept: 0, too_long: 0 };
    await ClassNarrativeService.applyFocus(narrativeId, context.reportId, userId);
    const objectives = new Map((await prismaClient.classReportSubject.findMany({ where: { report_id: context.reportId }, select: { subject_id: true, objectives: true } })).map((row) => [row.subject_id, (row.objectives as unknown as ReportObjective[]).map((objective) => objective.id)]));
    for (const student of students) {
      const resolved = ClassNarrativeService.resolve(data, student.id, await ClassNarrativeService.valuesOf(student.id, context.period));
      const done = isPeriod(context.kind) ? await ClassNarrativeService.applyPeriodStudent(context.reportId, student.id, resolved.perSubject, userId) : await ClassNarrativeService.applyStudent(context.reportId, student.id, resolved.highlights, resolved.home, userId, resolved.levels, objectives);
      result.written += done.written;
      result.kept += done.kept;
      result.too_long += done.tooLong;
    }
    return result;
  }

  // What each subject said it taught becomes the learning focus and the learning objectives of the subject in the report; a subject that wrote none keeps the ones it has.
  private static async applyFocus(narrativeId: string, reportId: string, userId: string) {
    const rows = await prismaClient.classNarrativeSubject.findMany({ where: { narrative_id: narrativeId }, select: { subject_id: true, focus: true, objectives: true } });
    for (const row of rows) {
      const objectives = row.objectives as unknown as ReportObjective[];
      const data = { ...(row.focus.trim() === "" ? {} : { focus: row.focus }), ...(objectives.length === 0 ? {} : { objectives }) };
      if (Object.keys(data).length === 0) continue;
      await prismaClient.classReportSubject.updateMany({ where: { report_id: reportId, subject_id: row.subject_id }, data: { ...data, version: { increment: 1 }, updated_by_id: userId } });
    }
  }

  private static async applyPeriodStudent(reportId: string, studentId: string, perSubject: Map<string, Texts>, userId: string) {
    return serializable(async (tx) => {
      const found = await tx.studentReport.findUnique({ where: { report_id_student_id: { report_id: reportId, student_id: studentId } }, select: { id: true } });
      const row = found ?? (await tx.studentReport.create({ data: { report_id: reportId, student_id: studentId, version: 0 }, select: { id: true } }));
      const custom = await tx.classReportCustomEdit.findMany({ where: { student_report_id: row.id }, select: { subject_key: true, field: true } });
      const out = { written: 0, kept: 0, tooLong: 0 };
      for (const [subjectId, texts] of perSubject) {
        const current = await tx.studentReportSubject.findUnique({ where: { student_report_id_subject_id: { student_report_id: row.id, subject_id: subjectId } }, select: { id: true, texts: true } });
        const merged = { accomplishments: "", areas_of_growth: "", classroom_support: "", parental_support: "", closing: "", ...((current?.texts ?? {}) as Record<string, string>) };
        let changed = 0;
        for (const part of PERIOD_PARTS) {
          const text = texts[part];
          if (text === undefined) continue;
          if (custom.some((edit) => edit.subject_key === subjectId && edit.field === part)) out.kept += 1;
          else if (text.length > partMax(part)) out.tooLong += 1;
          else {
            merged[part] = text;
            changed += 1;
          }
        }
        if (changed === 0) continue;
        if (current) await tx.studentReportSubject.update({ where: { id: current.id }, data: { texts: merged, version: { increment: 1 }, updated_by_id: userId } });
        else await tx.studentReportSubject.create({ data: { student_report_id: row.id, subject_id: subjectId, texts: merged, version: 1, updated_by_id: userId } });
        out.written += changed;
      }
      return out;
    });
  }

  private static async applyStudent(reportId: string, studentId: string, highlights: Map<string, string>, home: Partial<Record<(typeof HOMEROOM_PARTS)[number], string>>, userId: string, levels: Map<string, number>, objectives: Map<string, string[]>) {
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
      // Each objective without a level starts at the level of the group; a level the teacher marked stays.
      for (const [subjectId, level] of levels) {
        const ids = objectives.get(subjectId) ?? [];
        if (ids.length === 0) continue;
        const current = await tx.studentReportSubject.findUnique({ where: { student_report_id_subject_id: { student_report_id: row.id, subject_id: subjectId } }, select: { id: true, levels: true } });
        const marked = (current?.levels ?? {}) as Record<string, number>;
        const missing = ids.filter((id) => marked[id] === undefined);
        if (missing.length === 0) continue;
        const merged = { ...marked, ...Object.fromEntries(missing.map((id) => [id, level])) };
        if (current) await tx.studentReportSubject.update({ where: { id: current.id }, data: { levels: merged, version: { increment: 1 }, updated_by_id: userId } });
        else await tx.studentReportSubject.create({ data: { student_report_id: row.id, subject_id: subjectId, highlight: "", levels: merged, version: 1, updated_by_id: userId } });
      }
      return out;
    });
  }
}
