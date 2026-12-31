import { NarrativeRevisionStatus } from "../constants/class-narrative";
import { ClassNarrativeDecision, ClassNarrativeLearningObjectiveStatus, ClassNarrativeStatus, ClassReportKind, TeacherRole, type Prisma } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import { Permission } from "../permissions";
import { revisionItems, summaryProgressOf } from "./class-narrative-service";
import { ClassSubjectService } from "./class-subject-service";
import { ReviewChainService, type ReviewChain } from "./review-chain-service";
import { UnitScopeService } from "./unit-scope-service";

export type WaitingReport = { class_id: string; kind: ClassReportKind };

const HOMEROOM = [TeacherRole.HOMEROOM, TeacherRole.SUPPORTING_HOMEROOM];
// What moves a narrative from one side to the other; the last of them says why it is with its writers.
const HANDOFFS = [ClassNarrativeDecision.SUBMITTED, ClassNarrativeDecision.WITHDRAWN, ClassNarrativeDecision.REVISION_REQUESTED, ClassNarrativeDecision.RETURNED_TO_DRAFT];
const writerSelect = {
  id: true,
  class_id: true,
  kind: true,
  status: true,
  photos_done_at: true,
  // The fields of the homeroom summary, named here since this file and the narrative service import each other.
  summary_version: true,
  summary_done_at: true,
  summary_focus_done_at: true,
  summary_levels_done_at: true,
  focus_general: true,
  grade_scopes: true,
  subjects: { select: { subject_id: true, writer_person_id: true, done_at: true, learning_objective_status: true, grade_scopes: true } },
  events: { where: { done_at: null }, select: { id: true } },
  reviews: { where: { decision: { in: HANDOFFS } }, orderBy: { created_at: "desc" }, take: 1, select: { decision: true, comment: true } },
} satisfies Prisma.ClassNarrativeSelect;
type WriterRow = Prisma.ClassNarrativeGetPayload<{ select: typeof writerSelect }>;

const scopeOpen = (scopes: unknown) => scopes !== null && typeof scopes === "object" && Object.values(scopes).some((scope) => (scope as { done?: unknown } | null)?.done === false);

// The class reports that wait for one person, read from where each report stands: it goes away when the person acts on it, not when they look at it.
export class ReportWaitingService {
  static async forPerson(principal: AuthPrincipal, classId?: string): Promise<WaitingReport[]> {
    const reviews = await ReportWaitingService.toReview(principal, classId);
    const writes = await ReportWaitingService.toRevise(principal, classId);
    return [...reviews, ...writes];
  }

  // In review, in a phase where they are a reviewer who has not approved yet. Never of a class they teach.
  private static async toReview(principal: AuthPrincipal, classId?: string): Promise<WaitingReport[]> {
    const { id: userId, permissions } = principal.user;
    if (![Permission.REPORT_MANAGE, Permission.REPORT_REVIEW, Permission.REPORT_APPROVE].some((key) => permissions.includes(key))) return [];
    const rows = await prismaClient.classNarrative.findMany({
      where: { status: ClassNarrativeStatus.EDITOR_REVIEW, class: { is_active: true, ...(classId ? { id: classId } : {}), AND: [UnitScopeService.classWhere(await UnitScopeService.of(principal))] } },
      select: { class_id: true, kind: true, month: true, review_phase: true, approvals: { where: { user_id: userId }, select: { phase: true } } },
    });
    const teachers = await ReviewChainService.teachersOf([...new Set(rows.map((row) => row.class_id))]);
    const chains = new Map<string, ReviewChain>();
    const waiting: WaitingReport[] = [];
    for (const row of rows) {
      const teaching = teachers.get(row.class_id) ?? new Set<string>();
      if (teaching.has(userId)) continue;
      const key = `${row.class_id}:${row.kind}:${row.month.toISOString()}`;
      if (!chains.has(key)) chains.set(key, await ReviewChainService.forClass(row.class_id, row.kind, row.month));
      const chain = ReviewChainService.excluding(chains.get(key)!, teaching);
      const phase = ReviewChainService.current(chain, row.review_phase);
      if (ReviewChainService.may(chain, phase, userId, permissions) && !row.approvals.some((approval) => approval.phase === phase)) waiting.push({ class_id: row.class_id, kind: row.kind });
    }
    return waiting;
  }

  // Sent back, by a revision or from approved to draft, with a part of theirs still open.
  private static async toRevise(principal: AuthPrincipal, classId?: string): Promise<WaitingReport[]> {
    const me = principal.claims.sub;
    const rows = await prismaClient.classNarrative.findMany({
      where: {
        status: { in: [ClassNarrativeStatus.REVISION_REQUESTED, ClassNarrativeStatus.DRAFT] },
        reviews: { some: { decision: { in: [ClassNarrativeDecision.REVISION_REQUESTED, ClassNarrativeDecision.RETURNED_TO_DRAFT] } } },
        class: { is_active: true, ...(classId ? { id: classId } : {}), teaching_assignments: { some: { member_person_id: me } } },
      },
      select: writerSelect,
    });
    const waiting: WaitingReport[] = [];
    for (const row of rows) {
      if (row.status === ClassNarrativeStatus.DRAFT && row.reviews[0]?.decision !== ClassNarrativeDecision.RETURNED_TO_DRAFT) continue;
      if ((await ReportWaitingService.writersLeft(row)).has(me)) waiting.push({ class_id: row.class_id, kind: row.kind });
    }
    return waiting;
  }

  // Who still has something to do on a narrative that was sent back: the writer of each open point and each open subject, and the homeroom teachers for the rest.
  private static async writersLeft(row: WriterRow): Promise<Set<string>> {
    const people = new Set<string>();
    const homeroom = await prismaClient.teachingAssignment.findMany({ where: { class_id: row.class_id, role: { in: HOMEROOM } }, select: { member_person_id: true } });
    const writers = new Map((await ClassSubjectService.compose(row.class_id)).map((subject) => [subject.subject.id, subject.writers.map((writer) => writer.person_id)]));
    const ofHomeroom = () => homeroom.forEach((teacher) => people.add(teacher.member_person_id));
    const ofSubject = (subjectId: string) => {
      const allowed = writers.get(subjectId) ?? [];
      const own = row.subjects.find((subject) => subject.subject_id === subjectId)?.writer_person_id;
      for (const person of own && allowed.includes(own) ? [own] : allowed) people.add(person);
    };

    // A request from before points were kept apart has none to answer; its open parts say what is left.
    const points = row.status === ClassNarrativeStatus.REVISION_REQUESTED ? revisionItems(row.reviews[0]?.comment ?? "").filter((item) => "comment" in item && item.status === NarrativeRevisionStatus.OPEN) : [];
    for (const { target } of points) {
      if (target.subject_id) ofSubject(target.subject_id);
      else ofHomeroom();
    }
    for (const subject of row.subjects) {
      if (subject.learning_objective_status === ClassNarrativeLearningObjectiveStatus.NOT_APPLICABLE) continue;
      if (subject.done_at === null || scopeOpen(subject.grade_scopes)) ofSubject(subject.subject_id);
    }
    if (row.events.length > 0 || row.photos_done_at === null) ofHomeroom();
    if (row.kind === ClassReportKind.MONTHLY) {
      const grades = await prismaClient.student.groupBy({ by: ["grade_id"], where: { class_id: row.class_id, is_active: true } });
      const summary = summaryProgressOf(row, grades.flatMap((grade) => (grade.grade_id ? [grade.grade_id] : [])));
      if (!summary.focus_done || !summary.levels_done) ofHomeroom();
    }
    // Everything is done and it was not sent yet: the homeroom teacher looks at what is missing.
    if (people.size === 0) ofHomeroom();
    return people;
  }
}
