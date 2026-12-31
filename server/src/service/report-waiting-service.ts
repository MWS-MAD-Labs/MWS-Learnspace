import { NarrativeRevisionStatus } from "../constants/class-narrative";
import { ReviewPhaseRole, WaitingAct } from "../constants/iep-narrative";
import { ClassNarrativeDecision, ClassNarrativeLearningObjectiveStatus, ClassNarrativeStatus, ClassReportKind, TeacherRole, type Prisma } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import type { WaitingReportResponse } from "../model/class-report-model";
import { Permission } from "../permissions";
import { formatIsoDate } from "../utils/date";
import { revisionItems, summaryProgressOf } from "./class-narrative-service";
import { ClassSubjectService } from "./class-subject-service";
import { ReviewChainService, type ReviewChain } from "./review-chain-service";
import { UnitScopeService } from "./unit-scope-service";

export type WaitingReport = WaitingReportResponse & { narrative_id: string };

const HOMEROOM = [TeacherRole.HOMEROOM, TeacherRole.SUPPORTING_HOMEROOM];
// What moves a narrative from one side to the other; the last of them says why it is with its writers.
const HANDOFFS = [ClassNarrativeDecision.SUBMITTED, ClassNarrativeDecision.WITHDRAWN, ClassNarrativeDecision.REVISION_REQUESTED, ClassNarrativeDecision.RETURNED_TO_DRAFT];
const reportSelect = {
  id: true,
  class_id: true,
  kind: true,
  month: true,
  class: { select: { name: true } },
  semester: { select: { id: true, name: true, half_end_date: true, end_date: true } },
} satisfies Prisma.ClassNarrativeSelect;
type ReportRow = Prisma.ClassNarrativeGetPayload<{ select: typeof reportSelect }>;
const writerSelect = {
  ...reportSelect,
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
  reviews: { where: { decision: { in: HANDOFFS } }, orderBy: { created_at: "desc" }, take: 1, select: { decision: true, comment: true, created_at: true } },
} satisfies Prisma.ClassNarrativeSelect;
type WriterRow = Prisma.ClassNarrativeGetPayload<{ select: typeof writerSelect }>;

// A Mid Semester or Semester report belongs to the month its period ends.
const reportMonth = (row: ReportRow) => {
  const end = row.kind === ClassReportKind.MONTHLY ? row.month : row.kind === ClassReportKind.MID_SEMESTER ? (row.semester?.half_end_date ?? row.month) : (row.semester?.end_date ?? row.month);
  return formatIsoDate(end).slice(0, 7);
};
const described = (row: ReportRow) => ({
  narrative_id: row.id,
  class: { id: row.class_id, name: row.class.name },
  kind: row.kind,
  month: reportMonth(row),
  semester: row.kind === ClassReportKind.MONTHLY || !row.semester ? null : { id: row.semester.id, name: row.semester.name },
});
// A request from before points were kept apart has none to answer.
export const openPoints = (comment: string) => revisionItems(comment).filter((item) => "comment" in item && item.status === NarrativeRevisionStatus.OPEN);

const scopeOpen = (scopes: unknown) => scopes !== null && typeof scopes === "object" && Object.values(scopes).some((scope) => (scope as { done?: unknown } | null)?.done === false);

// The class reports that wait for one person, read from where each report stands: it goes away when the person acts on it, not when they look at it.
export class ReportWaitingService {
  static async forPerson(principal: AuthPrincipal, classId?: string): Promise<WaitingReport[]> {
    const reviews = await ReportWaitingService.toReview(principal, classId);
    const writes = await ReportWaitingService.toRevise(principal, classId);
    return [...reviews, ...writes].sort((left, right) => (left.since ?? "").localeCompare(right.since ?? "") || left.class.name.localeCompare(right.class.name, undefined, { numeric: true }));
  }

  // In review, in a phase where they are a reviewer who has not approved yet. Never of a class they teach.
  private static async toReview(principal: AuthPrincipal, classId?: string): Promise<WaitingReport[]> {
    const { id: userId, permissions } = principal.user;
    if (![Permission.REPORT_MANAGE, Permission.REPORT_REVIEW, Permission.REPORT_APPROVE].some((key) => permissions.includes(key))) return [];
    const rows = await prismaClient.classNarrative.findMany({
      where: { status: ClassNarrativeStatus.EDITOR_REVIEW, class: { is_active: true, ...(classId ? { id: classId } : {}), AND: [UnitScopeService.classWhere(await UnitScopeService.of(principal))] } },
      select: { ...reportSelect, review_phase: true, reviews: { where: { decision: { in: [ClassNarrativeDecision.SUBMITTED, ClassNarrativeDecision.APPROVED] } }, orderBy: { created_at: "desc" }, take: 1, select: { created_at: true } }, approvals: { where: { user_id: userId }, select: { phase: true } } },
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
      if (!ReviewChainService.may(chain, phase, userId, permissions) || row.approvals.some((approval) => approval.phase === phase)) continue;
      const held = chain.phases[phase]!;
      const act = held.role === ReviewPhaseRole.SIGN_OFF ? WaitingAct.SIGN_OFF : WaitingAct.REVIEW;
      waiting.push({ ...described(row), act, phase_name: held.name ?? null, points: 0, since: row.reviews[0]?.created_at.toISOString() ?? null });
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
      if (!(await ReportWaitingService.writersLeft(row)).people.has(me)) continue;
      const asked = row.reviews[0];
      const points = row.status === ClassNarrativeStatus.REVISION_REQUESTED ? openPoints(asked?.comment ?? "").length : 0;
      waiting.push({ ...described(row), act: WaitingAct.REVISE, phase_name: null, points, since: asked?.created_at.toISOString() ?? null });
    }
    return waiting;
  }

  // Which of these reports, all in revision, still have something for a homeroom teacher; the others wait for a subject teacher only.
  static async homeroomLeft(narrativeIds: readonly string[]): Promise<Set<string>> {
    const rows = narrativeIds.length === 0 ? [] : await prismaClient.classNarrative.findMany({ where: { id: { in: [...narrativeIds] } }, select: writerSelect });
    const left = new Set<string>();
    for (const row of rows) if ((await ReportWaitingService.writersLeft(row)).homeroom) left.add(row.id);
    return left;
  }

  // Who still has something to do on a narrative that was sent back: the writer of each open point and each open subject, and the homeroom teachers for the rest.
  private static async writersLeft(row: WriterRow): Promise<{ people: Set<string>; homeroom: boolean }> {
    const people = new Set<string>();
    const homeroom = await prismaClient.teachingAssignment.findMany({ where: { class_id: row.class_id, role: { in: HOMEROOM } }, select: { member_person_id: true } });
    const writers = new Map((await ClassSubjectService.compose(row.class_id)).map((subject) => [subject.subject.id, subject.writers.map((writer) => writer.person_id)]));
    const ofHomeroom = () => homeroom.forEach((teacher) => people.add(teacher.member_person_id));
    const ofSubject = (subjectId: string) => {
      const allowed = writers.get(subjectId) ?? [];
      const own = row.subjects.find((subject) => subject.subject_id === subjectId)?.writer_person_id;
      for (const person of own && allowed.includes(own) ? [own] : allowed) people.add(person);
    };

    const points = row.status === ClassNarrativeStatus.REVISION_REQUESTED ? openPoints(row.reviews[0]?.comment ?? "") : [];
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
    return { people, homeroom: homeroom.some((teacher) => people.has(teacher.member_person_id)) };
  }
}
