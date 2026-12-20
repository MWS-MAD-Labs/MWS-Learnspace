import type { ClassReportKind as ClassReportKindType, Prisma, UserNotificationKind } from "../generated/prisma/client";
import { ClassReportKind, ReviewKind, TeacherRole } from "../generated/prisma/client";
import { LIMITS } from "../constants/limits";
import { ReviewPhaseRole, reviewPhaseRole } from "../constants/iep-narrative";
import { Permission } from "../permissions";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import type { UserNotificationItem, UserNotificationListResponse } from "../model/user-notification-model";
import type { NarrativeReviewTarget } from "../model/class-narrative-model";
import type { MarkNotificationReportReadRequest } from "../validation/user-notification-validation";
import { formatIsoDate } from "../utils/date";
import { ClassAccessService } from "./class-access-service";

type Tx = Prisma.TransactionClient;
type NarrativeContext = { classId: string; kind: ClassReportKindType; monthKey: Date };
type PhaseRow = { position: number; effective_from: Date; reviewers: { user: { id: string; central_person_id: string; permissions: string[] } }[] };

const REVIEW_KIND: Record<ClassReportKindType, ReviewKind> = {
  [ClassReportKind.MONTHLY]: ReviewKind.CLASS_REPORT,
  [ClassReportKind.MID_SEMESTER]: ReviewKind.CLASS_MID_SEMESTER,
  [ClassReportKind.SEMESTER]: ReviewKind.CLASS_SEMESTER,
};

const effectiveRows = (rows: PhaseRow[], period: Date): PhaseRow[] => {
  const eligible = rows.filter((row) => row.effective_from.getTime() <= period.getTime());
  if (eligible.length === 0) return [];
  const effective = Math.max(...eligible.map((row) => row.effective_from.getTime()));
  return eligible.filter((row) => row.effective_from.getTime() === effective).sort((a, b) => a.position - b.position);
};

export class UserNotificationService {
  static async list(userId: string): Promise<UserNotificationListResponse> {
    const rows = await prismaClient.userNotification.findMany({
      where: { recipient_id: userId },
      orderBy: { created_at: "desc" },
      take: LIMITS.NOTIFICATIONS_PAGE_MAX,
      select: { id: true, kind: true, report_kind: true, period: true, created_at: true, class: { select: { id: true, name: true } } },
    });
    const unread = await prismaClient.userNotification.count({ where: { recipient_id: userId, read_at: null } });
    return { items: rows.map((row): UserNotificationItem => ({ ...row, period: formatIsoDate(row.period), created_at: row.created_at.toISOString() })), unread };
  }

  static async attention(userId: string): Promise<{ reports: boolean }> {
    return { reports: (await prismaClient.userNotification.count({ where: { recipient_id: userId, read_at: null } })) > 0 };
  }

  static async classAttention(classId: string, principal: AuthPrincipal): Promise<Record<ClassReportKindType, boolean>> {
    await ClassAccessService.assertCanSee(classId, principal);
    const rows = await prismaClient.userNotification.groupBy({
      by: ["report_kind"],
      where: { recipient_id: principal.user.id, class_id: classId, read_at: null },
      _count: { _all: true },
    });
    const unread = new Set(rows.filter((row) => row._count._all > 0).map((row) => row.report_kind));
    return {
      [ClassReportKind.MONTHLY]: unread.has(ClassReportKind.MONTHLY),
      [ClassReportKind.MID_SEMESTER]: unread.has(ClassReportKind.MID_SEMESTER),
      [ClassReportKind.SEMESTER]: unread.has(ClassReportKind.SEMESTER),
    };
  }

  static async markReportRead(request: MarkNotificationReportReadRequest, principal: AuthPrincipal): Promise<{ updated: number }> {
    await ClassAccessService.assertCanSee(request.class_id, principal);
    const period = request.report_kind === ClassReportKind.MONTHLY
      ? /^\d{4}-(0[1-9]|1[0-2])$/.test(request.period_key) ? new Date(`${request.period_key}-01T00:00:00.000Z`) : null
      : (await prismaClient.semester.findUnique({ where: { id: request.period_key }, select: { start_date: true } }))?.start_date ?? null;
    if (!period) return { updated: 0 };
    const result = await prismaClient.userNotification.updateMany({
      where: {
        recipient_id: principal.user.id,
        class_id: request.class_id,
        report_kind: request.report_kind,
        period,
        read_at: null,
      },
      data: { read_at: new Date() },
    });
    return { updated: result.count };
  }

  static async markAllRead(userId: string): Promise<{ updated: number }> {
    const result = await prismaClient.userNotification.updateMany({ where: { recipient_id: userId, read_at: null }, data: { read_at: new Date() } });
    return { updated: result.count };
  }

  // Record review handoffs in the same transaction as the narrative state transition.
  static async reviewers(tx: Tx, context: NarrativeContext, sourceEventId: string, kind: UserNotificationKind, phase: number): Promise<void> {
    const klass = await tx.class.findUnique({ where: { id: context.classId }, select: { grade: { select: { unit_id: true } } } });
    if (!klass) return;
    const assignments = await tx.teachingAssignment.findMany({ where: { class_id: context.classId }, select: { member_person_id: true } });
    const reviewKind = REVIEW_KIND[context.kind];
    const classRows = await tx.classReviewPhase.findMany({
      where: { class_id: context.classId, kind: reviewKind },
      select: { position: true, effective_from: true, reviewers: { select: { user: { select: { id: true, central_person_id: true, permissions: true } } } } },
    });
    let rows = effectiveRows(classRows, context.monthKey);
    if (rows.length === 0 && klass.grade.unit_id) {
      const unitRows = await tx.unitReviewPhase.findMany({
        where: { unit_id: klass.grade.unit_id, kind: reviewKind },
        select: { position: true, effective_from: true, reviewers: { select: { user: { select: { id: true, central_person_id: true, permissions: true } } } } },
      });
      rows = effectiveRows(unitRows, context.monthKey);
    }
    const people = new Set(assignments.map((assignment) => assignment.member_person_id));
    const held = rows.find((row) => row.position === phase);
    const role = reviewPhaseRole(reviewKind, phase, rows.length);
    const recipients = held?.reviewers.map((seat) => seat.user).filter((user) => {
      if (people.has(user.central_person_id)) return false;
      return role === ReviewPhaseRole.SIGN_OFF ? user.permissions.includes(Permission.REPORT_APPROVE) : user.permissions.includes(Permission.REPORT_REVIEW) || user.permissions.includes(Permission.REPORT_MANAGE);
    }).map((user) => user.id) ?? [];
    await UserNotificationService.create(tx, recipients, sourceEventId, kind, context);
  }

  static async writers(tx: Tx, context: NarrativeContext, sourceEventId: string, kind: UserNotificationKind, targets?: NarrativeReviewTarget[]): Promise<void> {
    const subjectIds = targets?.filter((target) => target.scope === "SUBJECT" || target.scope === "SUBJECT_PART").map((target) => target.subject_id).filter((id): id is string => id !== undefined);
    const all = targets === undefined || targets.length === 0;
    const homeroomNeeded = all || targets!.some((target) => target.scope === "GENERAL" || target.scope === "SUMMARY" || target.scope === "SUMMARY_PART" || target.scope === "EVENT" || (target.scope === "PHOTO" && !target.subject_id));
    const subjects = subjectIds?.length
      ? await tx.classNarrativeSubject.findMany({ where: { narrative: { class_id: context.classId, kind: context.kind, month: context.monthKey }, subject_id: { in: subjectIds } }, select: { writer_person_id: true } })
      : all ? await tx.classNarrativeSubject.findMany({ where: { narrative: { class_id: context.classId, kind: context.kind, month: context.monthKey } }, select: { writer_person_id: true } }) : [];
    const homeroom = homeroomNeeded ? await tx.teachingAssignment.findMany({ where: { class_id: context.classId, role: { in: [TeacherRole.HOMEROOM, TeacherRole.SUPPORTING_HOMEROOM] } }, select: { member_person_id: true } }) : [];
    const people = [...new Set([...subjects.map((row) => row.writer_person_id).filter((id): id is string => id !== null), ...homeroom.map((row) => row.member_person_id)])];
    const users = people.length === 0 ? [] : await tx.user.findMany({ where: { central_person_id: { in: people } }, select: { id: true, permissions: true } });
    const recipients = users.filter((user) => user.permissions.includes(Permission.REPORT_READ) || user.permissions.includes(Permission.REPORT_WRITE)).map((user) => user.id);
    await UserNotificationService.create(tx, recipients, sourceEventId, kind, context);
  }

  private static async create(tx: Tx, userIds: string[], sourceEventId: string, kind: UserNotificationKind, context: NarrativeContext): Promise<void> {
    const recipients = [...new Set(userIds)];
    if (recipients.length === 0) return;
    await tx.userNotification.createMany({
      data: recipients.map((recipient_id) => ({ recipient_id, source_event_id: sourceEventId, kind, class_id: context.classId, report_kind: context.kind, period: context.monthKey })),
      skipDuplicates: true,
    });
  }
}
