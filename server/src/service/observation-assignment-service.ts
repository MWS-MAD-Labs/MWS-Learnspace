import { AuthErrorMessage } from "../constants/auth";
import { OBSERVATION_VIEW_DEDUPE_MINUTES, ObservationErrorMessage } from "../constants/observation";
import { ResponseError } from "../error/response-error";
import { ObservationAction, ObservationStatus, Prisma } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import {
  ASSIGNMENT_INCLUDE,
  toAssignmentResponse,
  toDefinitionResponse,
  toFedcResponse,
  type AssignmentDetailResponse,
  type AssignmentListResponse,
  type AssignmentResponse,
  type ObservationHistoryItem,
  type SupportTeacherResponse,
} from "../model/observation-model";
import { parseIsoDate } from "../utils/date";
import { Permission } from "../permissions";
import type { AssignRequest, CancelRequest, ObservationListQuery } from "../validation/observation-validation";
import { ObservationAccessService } from "./observation-access-service";

const OPEN: ObservationStatus[] = [ObservationStatus.PENDING, ObservationStatus.IN_PROGRESS];
const SERIALIZATION_FAILURE = "P2034";

// Serializable, so two people never both claim the same open assignment.
export async function serializable<T>(work: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  try {
    return await prismaClient.$transaction(work, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === SERIALIZATION_FAILURE) {
      throw new ResponseError(409, ObservationErrorMessage.VERSION_CONFLICT);
    }
    throw error;
  }
}

export const logChange = (tx: Prisma.TransactionClient, assignmentId: string, action: ObservationAction, principal: AuthPrincipal) =>
  tx.observationChange.create({ data: { assignment_id: assignmentId, action, changed_by_id: principal.user.id } });

const MS_PER_MINUTE = 60_000;

// Reading someone else's answers is part of the audit trail. A reader who opens the same ones
// again within a few minutes is logged once, so refreshing a page does not fill the log.
async function logViews(assignmentIds: readonly string[], principal: AuthPrincipal) {
  if (assignmentIds.length === 0) return;
  const since = new Date(Date.now() - OBSERVATION_VIEW_DEDUPE_MINUTES * MS_PER_MINUTE);
  const recent = await prismaClient.observationChange.findMany({
    where: { assignment_id: { in: [...assignmentIds] }, action: ObservationAction.VIEWED, changed_by_id: principal.user.id, created_at: { gte: since } },
    select: { assignment_id: true },
  });
  const seen = new Set(recent.map((change) => change.assignment_id));
  const fresh = assignmentIds.filter((id) => !seen.has(id));
  if (fresh.length === 0) return;
  await prismaClient.observationChange.createMany({
    data: fresh.map((assignment_id) => ({ assignment_id, action: ObservationAction.VIEWED, changed_by_id: principal.user.id })),
  });
}

export class ObservationAssignmentService {
  static async assign(request: AssignRequest, principal: AuthPrincipal): Promise<AssignmentResponse> {
    const student = await prismaClient.student.findFirst({ where: { id: request.student_id, is_active: true }, select: { id: true } });
    if (!student) throw new ResponseError(404, ObservationErrorMessage.STUDENT_NOT_FOUND);
    if (!(await ObservationAccessService.canManageStudent(student.id, principal))) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);

    const definition = await prismaClient.observationDefinition.findUnique({ where: { id: request.definition_id } });
    if (!definition) throw new ResponseError(404, ObservationErrorMessage.DEFINITION_NOT_FOUND);
    if (!definition.published_at) throw new ResponseError(409, ObservationErrorMessage.DEFINITION_NOT_PUBLISHED);

    // The teacher must support the student in Central, so nobody gets a student they have no part in.
    const support = await prismaClient.studentSupport.findFirst({
      where: { student_id: student.id, member_person_id: request.assigned_to_person_id },
      select: { member_name: true, member_email: true },
    });
    if (!support) throw new ResponseError(400, ObservationErrorMessage.NOT_SUPPORTED_BY_TEACHER);

    return serializable(async (tx) => {
      const open = await tx.observationAssignment.count({
        where: { student_id: student.id, status: { in: OPEN }, definition: { key: definition.key } },
      });
      if (open > 0) throw new ResponseError(409, ObservationErrorMessage.ALREADY_ASSIGNED);
      const row = await tx.observationAssignment.create({
        data: {
          student_id: student.id,
          definition_id: definition.id,
          assigned_to_person_id: request.assigned_to_person_id,
          assigned_to_name: support.member_name,
          assigned_to_email: support.member_email,
          assigned_by_id: principal.user.id,
          due_date: parseIsoDate(request.due_date),
          notes: request.notes,
        },
        include: ASSIGNMENT_INCLUDE,
      });
      await logChange(tx, row.id, ObservationAction.ASSIGNED, principal);
      return toAssignmentResponse(row);
    });
  }

  static async list(query: ObservationListQuery, principal: AuthPrincipal): Promise<AssignmentListResponse> {
    const where: Prisma.ObservationAssignmentWhereInput = {
      AND: [
        await ObservationAccessService.assignmentWhere(principal),
        {
          ...(query.status ? { status: query.status } : {}),
          ...(query.student_id ? { student_id: query.student_id } : {}),
          ...(query.assigned_to_person_id ? { assigned_to_person_id: query.assigned_to_person_id } : {}),
        },
      ],
    };
    const [total, rows] = await Promise.all([
      prismaClient.observationAssignment.count({ where }),
      prismaClient.observationAssignment.findMany({
        where,
        include: ASSIGNMENT_INCLUDE,
        orderBy: [{ due_date: "asc" }, { id: "asc" }],
        skip: (query.page - 1) * query.size,
        take: query.size,
      }),
    ]);
    return {
      items: rows.map(toAssignmentResponse),
      paging: { page: query.page, size: query.size, total, total_pages: Math.ceil(total / query.size) },
    };
  }

  // A draft is only for the teacher it belongs to; anyone else sees an answer once it is completed.
  static async get(id: string, principal: AuthPrincipal): Promise<AssignmentDetailResponse> {
    const row = await prismaClient.observationAssignment.findFirst({
      where: { AND: [{ id }, await ObservationAccessService.assignmentWhere(principal)] },
      include: { ...ASSIGNMENT_INCLUDE, definition: true, fedc: true },
    });
    if (!row) throw new ResponseError(404, ObservationErrorMessage.ASSIGNMENT_NOT_FOUND);
    const mine = row.assigned_to_person_id === principal.claims.sub;
    const showAnswers = row.fedc && (mine || row.status === ObservationStatus.COMPLETED);
    const definition = toDefinitionResponse(row.definition);
    if (showAnswers && !mine) await logViews([row.id], principal);
    return {
      ...toAssignmentResponse({ ...row, definition: row.definition }),
      definition: { id: definition.id, key: definition.key, version: definition.version, type: definition.type, title: definition.title, body: definition.body },
      fedc: showAnswers && row.fedc ? toFedcResponse(row.fedc) : null,
      can_record: mine && OPEN.includes(row.status) && principal.user.permissions.includes(Permission.OBSERVATION_RECORD),
    };
  }

  static async cancel(id: string, request: CancelRequest, principal: AuthPrincipal): Promise<AssignmentResponse> {
    const found = await prismaClient.observationAssignment.findUnique({ where: { id }, select: { student_id: true } });
    if (!found) throw new ResponseError(404, ObservationErrorMessage.ASSIGNMENT_NOT_FOUND);
    if (!(await ObservationAccessService.canManageStudent(found.student_id, principal))) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);

    return serializable(async (tx) => {
      const result = await tx.observationAssignment.updateMany({
        where: { id, status: { in: OPEN } },
        data: { status: ObservationStatus.CANCELLED, cancelled_at: new Date(), cancelled_by_id: principal.user.id, cancellation_reason: request.reason },
      });
      if (result.count === 0) throw new ResponseError(409, ObservationErrorMessage.NOT_OPEN);
      await logChange(tx, id, ObservationAction.CANCELLED, principal);
      return toAssignmentResponse(await tx.observationAssignment.findUniqueOrThrow({ where: { id }, include: ASSIGNMENT_INCLUDE }));
    });
  }

  // Teachers who support the student, so a manager can pick one. Only for students in the manager's unit.
  static async supportTeachers(studentId: string, principal: AuthPrincipal): Promise<SupportTeacherResponse[]> {
    const student = await prismaClient.student.findUnique({ where: { id: studentId }, select: { id: true } });
    if (!student) throw new ResponseError(404, ObservationErrorMessage.STUDENT_NOT_FOUND);
    if (!(await ObservationAccessService.canManageStudent(studentId, principal))) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
    const rows = await prismaClient.studentSupport.findMany({
      where: { student_id: studentId },
      select: { member_person_id: true, member_name: true, member_email: true },
      orderBy: [{ member_name: "asc" }, { member_person_id: "asc" }],
    });
    const seen = new Set<string>();
    return rows
      .filter((row) => (seen.has(row.member_person_id) ? false : (seen.add(row.member_person_id), true)))
      .map((row) => ({ person_id: row.member_person_id, name: row.member_name, email: row.member_email }));
  }

  // Completed observations of a student, newest first.
  static async history(studentId: string, principal: AuthPrincipal): Promise<ObservationHistoryItem[]> {
    await ObservationAccessService.assertCanReadStudent(studentId, principal);
    const rows = await prismaClient.observationAssignment.findMany({
      where: { student_id: studentId, status: ObservationStatus.COMPLETED, fedc: { isNot: null } },
      include: { ...ASSIGNMENT_INCLUDE, fedc: true },
      orderBy: [{ completed_at: "desc" }, { id: "desc" }],
    });
    await logViews(
      rows.filter((row) => row.assigned_to_person_id !== principal.claims.sub).map((row) => row.id),
      principal,
    );
    return rows.map((row) => {
      const assignment = toAssignmentResponse(row);
      return { assignment_id: row.id, definition: assignment.definition, assigned_to: assignment.assigned_to, fedc: toFedcResponse(row.fedc!) };
    });
  }
}
