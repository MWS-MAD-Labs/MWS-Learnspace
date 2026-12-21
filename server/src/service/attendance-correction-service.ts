import { AttendanceErrorMessage, CorrectionErrorMessage, CorrectionScope, CorrectionView } from "../constants/attendance";
import { AuthErrorMessage } from "../constants/auth";
import { ResponseError } from "../error/response-error";
import { AttendanceCorrectionStatus, Prisma } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import {
  correctionInclude,
  toCorrectionResponse,
  type CorrectionCountsResponse,
  type CorrectionListResponse,
  type CorrectionRequestResponse,
  type CorrectionRow,
} from "../model/attendance-correction-model";
import type { AuthPrincipal } from "../model/auth-model";
import { Permission } from "../permissions";
import { parseIsoDate } from "../utils/date";
import type { CorrectionListQuery, CorrectionRequestInput } from "../validation/attendance-validation";
import { activeYearCovering } from "./attendance-year";
import { ClassAccessService, inScope } from "./class-access-service";
import { UnitScopeService } from "./unit-scope-service";
import { isSerializationFailure } from "../utils/serializable";

const UNIQUE_VIOLATION = "P2002";
const DECIDED = [AttendanceCorrectionStatus.APPROVED, AttendanceCorrectionStatus.REJECTED];

const isCode = (error: unknown, code: string) => error instanceof Prisma.PrismaClientKnownRequestError && error.code === code;

const canApprove = (principal: AuthPrincipal) => principal.user.permissions.includes(Permission.ATTENDANCE_APPROVE);

// A submitted record changes through a request: asked once, decided by someone else, and only then asked again.
// Requests wait for people who hold attendance.approve in the unit of the class.
export class AttendanceCorrectionService {
  // The pending requests a person may decide: in their unit scope, never their own.
  private static async reviewWhere(principal: AuthPrincipal): Promise<Prisma.AttendanceCorrectionRequestWhereInput> {
    return {
      requested_by_id: { not: principal.user.id },
      record: { class: UnitScopeService.classWhere(await UnitScopeService.of(principal)) },
    };
  }

  private static async load(id: string): Promise<CorrectionRow> {
    const row = await prismaClient.attendanceCorrectionRequest.findUnique({ where: { id }, include: correctionInclude });
    if (!row) throw new ResponseError(404, CorrectionErrorMessage.NOT_FOUND);
    return row;
  }

  private static view(row: CorrectionRow, principal: AuthPrincipal, inUnit: boolean) {
    const own = row.requested_by_id === principal.user.id;
    const pending = row.status === AttendanceCorrectionStatus.PENDING;
    return { canCancel: own && pending, canDecide: !own && pending && inUnit && canApprove(principal) };
  }

  static async request(classId: string, input: CorrectionRequestInput, principal: AuthPrincipal): Promise<CorrectionRequestResponse> {
    await ClassAccessService.assertActiveClass(classId);
    const { correctable } = await ClassAccessService.attendanceAccess(classId, principal);
    if (!correctable || !inScope(correctable, input.student_id)) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
    await activeYearCovering(input.date);

    try {
      const id = await prismaClient.$transaction(
        async (tx) => {
          const record = await tx.attendanceRecord.findUnique({
            where: { student_id_class_id_date: { student_id: input.student_id, class_id: classId, date: parseIsoDate(input.date) } },
          });
          if (!record) throw new ResponseError(400, CorrectionErrorMessage.NOT_SUBMITTED);
          const minutes = input.minutes_late ?? null;
          if (record.status === input.status && record.minutes_late === minutes && record.notes === input.notes) {
            throw new ResponseError(400, CorrectionErrorMessage.NO_CHANGE);
          }
          const pending = await tx.attendanceCorrectionRequest.count({ where: { record_id: record.id, status: AttendanceCorrectionStatus.PENDING } });
          if (pending > 0) throw new ResponseError(409, CorrectionErrorMessage.PENDING_EXISTS);
          const created = await tx.attendanceCorrectionRequest.create({
            data: {
              record_id: record.id,
              requested_by_id: principal.user.id,
              previous_status: record.status,
              previous_minutes_late: record.minutes_late,
              previous_notes: record.notes,
              proposed_status: input.status,
              proposed_minutes_late: minutes,
              proposed_notes: input.notes,
              record_updated_at: record.updated_at,
              reason: input.reason,
            },
          });
          return created.id;
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
      return toCorrectionResponse(await AttendanceCorrectionService.load(id), { canCancel: true, canDecide: false });
    } catch (error) {
      if (isSerializationFailure(error) || isCode(error, UNIQUE_VIOLATION)) throw new ResponseError(409, CorrectionErrorMessage.PENDING_EXISTS);
      throw error;
    }
  }

  static async list(query: CorrectionListQuery, principal: AuthPrincipal): Promise<CorrectionListResponse> {
    const review = query.scope === CorrectionScope.REVIEW;
    if (review && !canApprove(principal)) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
    const status =
      query.view === CorrectionView.PENDING
        ? { status: AttendanceCorrectionStatus.PENDING }
        : { status: { not: AttendanceCorrectionStatus.PENDING } };
    const where: Prisma.AttendanceCorrectionRequestWhereInput = {
      ...status,
      ...(review ? await AttendanceCorrectionService.reviewWhere(principal) : { requested_by_id: principal.user.id }),
    };
    const [total, rows] = await Promise.all([
      prismaClient.attendanceCorrectionRequest.count({ where }),
      prismaClient.attendanceCorrectionRequest.findMany({
        where,
        orderBy: [{ created_at: query.view === CorrectionView.PENDING ? "asc" : "desc" }, { id: "desc" }],
        skip: (query.page - 1) * query.size,
        take: query.size,
        include: correctionInclude,
      }),
    ]);
    return {
      // Everything in the review list is in the unit scope already.
      items: rows.map((row) => toCorrectionResponse(row, AttendanceCorrectionService.view(row, principal, review))),
      paging: { page: query.page, size: query.size, total, total_pages: Math.max(1, Math.ceil(total / query.size)) },
    };
  }

  static async counts(principal: AuthPrincipal): Promise<CorrectionCountsResponse> {
    const [toReview, unseen] = await Promise.all([
      canApprove(principal)
        ? prismaClient.attendanceCorrectionRequest.count({
            where: { status: AttendanceCorrectionStatus.PENDING, ...(await AttendanceCorrectionService.reviewWhere(principal)) },
          })
        : 0,
      prismaClient.attendanceCorrectionRequest.count({
        where: { requested_by_id: principal.user.id, status: { in: DECIDED }, requester_seen_at: null },
      }),
    ]);
    return { to_review: toReview, unseen_decided: unseen };
  }

  // The requester has opened the list, so their decided requests stop counting as new.
  static async markSeen(principal: AuthPrincipal): Promise<{ updated: number }> {
    const result = await prismaClient.attendanceCorrectionRequest.updateMany({
      where: { requested_by_id: principal.user.id, status: { in: DECIDED }, requester_seen_at: null },
      data: { requester_seen_at: new Date() },
    });
    return { updated: result.count };
  }

  static async cancel(id: string, principal: AuthPrincipal): Promise<CorrectionRequestResponse> {
    const row = await AttendanceCorrectionService.load(id);
    if (row.requested_by_id !== principal.user.id) throw new ResponseError(403, CorrectionErrorMessage.NOT_YOURS);
    const result = await prismaClient.attendanceCorrectionRequest.updateMany({
      where: { id, status: AttendanceCorrectionStatus.PENDING },
      data: { status: AttendanceCorrectionStatus.CANCELLED, decided_at: new Date() },
    });
    if (result.count === 0) throw new ResponseError(409, CorrectionErrorMessage.NOT_PENDING);
    return AttendanceCorrectionService.respond(id, principal);
  }

  static async approve(id: string, note: string | null, principal: AuthPrincipal): Promise<CorrectionRequestResponse> {
    await AttendanceCorrectionService.assertCanDecide(id, principal);
    try {
      await prismaClient.$transaction(
        async (tx) => {
          const row = await tx.attendanceCorrectionRequest.findUnique({ where: { id } });
          if (!row) throw new ResponseError(404, CorrectionErrorMessage.NOT_FOUND);
          if (row.status !== AttendanceCorrectionStatus.PENDING) throw new ResponseError(409, CorrectionErrorMessage.NOT_PENDING);
          const record = await tx.attendanceRecord.findUniqueOrThrow({ where: { id: row.record_id } });
          if (record.updated_at.getTime() !== row.record_updated_at.getTime()) throw new ResponseError(409, CorrectionErrorMessage.STALE);

          const values = { status: row.proposed_status, minutes_late: row.proposed_minutes_late, notes: row.proposed_notes };
          await tx.attendanceRecord.update({ where: { id: record.id }, data: { ...values, recorded_by_id: row.requested_by_id } });
          await tx.attendanceChange.create({
            data: {
              record_id: record.id,
              changed_by_id: row.requested_by_id,
              approved_by_id: principal.user.id,
              previous_status: record.status,
              previous_minutes_late: record.minutes_late,
              previous_notes: record.notes,
              ...values,
              reason: row.reason,
            },
          });
          await tx.attendanceCorrectionRequest.update({
            where: { id },
            data: { status: AttendanceCorrectionStatus.APPROVED, decided_by_id: principal.user.id, decided_at: new Date(), decision_note: note },
          });
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (error) {
      if (isSerializationFailure(error)) throw new ResponseError(409, AttendanceErrorMessage.VERSION_CONFLICT);
      throw error;
    }
    return AttendanceCorrectionService.respond(id, principal);
  }

  static async reject(id: string, note: string, principal: AuthPrincipal): Promise<CorrectionRequestResponse> {
    await AttendanceCorrectionService.assertCanDecide(id, principal);
    const result = await prismaClient.attendanceCorrectionRequest.updateMany({
      where: { id, status: AttendanceCorrectionStatus.PENDING },
      data: { status: AttendanceCorrectionStatus.REJECTED, decided_by_id: principal.user.id, decided_at: new Date(), decision_note: note },
    });
    if (result.count === 0) throw new ResponseError(409, CorrectionErrorMessage.NOT_PENDING);
    return AttendanceCorrectionService.respond(id, principal);
  }

  // Not your own request, and a class in your unit scope. The route checks attendance.approve.
  private static async assertCanDecide(id: string, principal: AuthPrincipal) {
    const row = await AttendanceCorrectionService.load(id);
    if (row.requested_by_id === principal.user.id) throw new ResponseError(403, CorrectionErrorMessage.OWN_REQUEST);
    if (!(await UnitScopeService.classInScope(await UnitScopeService.of(principal), row.record.class.id))) {
      throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
    }
    if (row.status !== AttendanceCorrectionStatus.PENDING) throw new ResponseError(409, CorrectionErrorMessage.NOT_PENDING);
  }

  private static async respond(id: string, principal: AuthPrincipal): Promise<CorrectionRequestResponse> {
    const row = await AttendanceCorrectionService.load(id);
    return toCorrectionResponse(row, AttendanceCorrectionService.view(row, principal, true));
  }
}
