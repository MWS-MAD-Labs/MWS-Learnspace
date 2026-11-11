import { AuthErrorMessage } from "../constants/auth";
import { IepErrorMessage } from "../constants/iep";
import { ResponseError } from "../error/response-error";
import type { Prisma } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import { Permission } from "../permissions";
import { UnitScopeService } from "./unit-scope-service";

const has = (principal: AuthPrincipal, permission: Permission) =>
  principal.user.permissions.includes(permission);

// Managers see eligible students by unit; teachers see only students they support.
export class IepAccessService {
  static async reach(
    principal: AuthPrincipal,
  ): Promise<Prisma.StudentWhereInput> {
    const base: Prisma.StudentWhereInput = {
      is_active: true,
      special_needs: true,
    };
    // Managers and directors see the students of their unit; the director's scope is the same rule.
    if (has(principal, Permission.IEP_MANAGE) || has(principal, Permission.IEP_APPROVE)) {
      const scope = await UnitScopeService.of(principal);
      return scope.all
        ? base
        : { ...base, class: UnitScopeService.classWhere(scope) };
    }
    return {
      ...base,
      supports: { some: { member_person_id: principal.claims.sub } },
    };
  }

  // Only the SE teacher of a student writes: goals, weekly evidence and reports. The coordinator guides and reviews.
  static async canWrite(
    studentId: string,
    principal: AuthPrincipal,
  ): Promise<boolean> {
    if (!has(principal, Permission.IEP_WRITE)) return false;
    return (
      (await prismaClient.student.count({
        where: {
          id: studentId,
          is_active: true,
          supports: { some: { member_person_id: principal.claims.sub } },
        },
      })) > 0
    );
  }

  // The coordinator of the unit guides a student who has an SE teacher: readiness, notes, reopening, what is allowed late.
  static async canGuide(
    studentId: string,
    principal: AuthPrincipal,
  ): Promise<boolean> {
    if (!has(principal, Permission.IEP_MANAGE)) return false;
    return (
      (await prismaClient.student.count({
        where: {
          id: studentId,
          ...(await IepAccessService.reach(principal)),
          supports: { some: {} },
        },
      })) > 0
    );
  }

  static async inReach(
    studentId: string,
    principal: AuthPrincipal,
  ): Promise<boolean> {
    return (
      (await prismaClient.student.count({
        where: { id: studentId, ...(await IepAccessService.reach(principal)) },
      })) > 0
    );
  }

  // 404 when the student does not exist, 403 when they are out of reach.
  static async assertCanRead(studentId: string, principal: AuthPrincipal) {
    const student = await prismaClient.student.findUnique({
      where: { id: studentId },
      select: { id: true },
    });
    if (!student)
      throw new ResponseError(404, IepErrorMessage.STUDENT_NOT_FOUND);
    if (!(await IepAccessService.inReach(studentId, principal)))
      throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
  }

  static async assertCanWrite(studentId: string, principal: AuthPrincipal) {
    await IepAccessService.assertCanRead(studentId, principal);
    if (!(await IepAccessService.canWrite(studentId, principal)))
      throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
  }

  static async assertCanGuide(studentId: string, principal: AuthPrincipal) {
    await IepAccessService.assertCanRead(studentId, principal);
    if (!(await IepAccessService.canGuide(studentId, principal)))
      throw new ResponseError(has(principal, Permission.IEP_MANAGE) ? 400 : 403, has(principal, Permission.IEP_MANAGE) ? IepErrorMessage.NO_SUPPORT_TEACHER : AuthErrorMessage.ACCESS_DENIED);
  }
}
