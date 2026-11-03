import { AuthErrorMessage } from "../constants/auth";
import { ObservationErrorMessage } from "../constants/observation";
import { ResponseError } from "../error/response-error";
import type { Prisma } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import { Permission } from "../permissions";
import { UnitScopeService } from "./unit-scope-service";

const has = (principal: AuthPrincipal, permission: Permission) => principal.user.permissions.includes(permission);

// Special education data is sensitive, so every route goes through here.
// Reach: students of the user's unit, students they support, students assigned to them.
export class ObservationAccessService {
  // Students of the user's unit scope; null means every student (scope.organization).
  // Not {}: an empty filter inside OR is easy to misread, so "every student" is spelled out by callers.
  static async unitStudentWhere(principal: AuthPrincipal): Promise<Prisma.StudentWhereInput | null> {
    const scope = await UnitScopeService.of(principal);
    return scope.all ? null : { class: UnitScopeService.classWhere(scope) };
  }

  // Students the user may read observations of; null means every student. Needs observation.read.
  static async readableStudentWhere(principal: AuthPrincipal): Promise<Prisma.StudentWhereInput | null> {
    const personId = principal.claims.sub;
    const unit = await ObservationAccessService.unitStudentWhere(principal);
    if (!unit) return null;
    return {
      OR: [
        unit,
        { supports: { some: { member_person_id: personId } } },
        { observation_assignments: { some: { assigned_to_person_id: personId } } },
      ],
    };
  }

  static async assertCanReadStudent(studentId: string, principal: AuthPrincipal) {
    const student = await prismaClient.student.findUnique({ where: { id: studentId }, select: { id: true } });
    if (!student) throw new ResponseError(404, ObservationErrorMessage.STUDENT_NOT_FOUND);
    if (!has(principal, Permission.OBSERVATION_READ)) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
    const reach = await prismaClient.student.count({ where: { id: studentId, ...((await ObservationAccessService.readableStudentWhere(principal)) ?? {}) } });
    if (reach === 0) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
  }

  // Assignments the user may list: their own, plus those of readable students for readers.
  static async assignmentWhere(principal: AuthPrincipal): Promise<Prisma.ObservationAssignmentWhereInput> {
    const own: Prisma.ObservationAssignmentWhereInput = { assigned_to_person_id: principal.claims.sub };
    if (!has(principal, Permission.OBSERVATION_READ)) return own;
    const readable = await ObservationAccessService.readableStudentWhere(principal);
    return readable ? { OR: [own, { student: readable }] } : {};
  }

  // A student a manager may hand out or cancel observations for: their unit only.
  static async canManageStudent(studentId: string, principal: AuthPrincipal): Promise<boolean> {
    const unit = await ObservationAccessService.unitStudentWhere(principal);
    return (await prismaClient.student.count({ where: { id: studentId, ...(unit ?? {}) } })) > 0;
  }
}
