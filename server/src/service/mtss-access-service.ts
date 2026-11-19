import { AuthErrorMessage } from "../constants/auth";
import { MtssErrorMessage } from "../constants/mtss";
import { ResponseError } from "../error/response-error";
import { UserStatus, type Prisma } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import { Permission } from "../permissions";
import { UnitScopeService } from "./unit-scope-service";

const has = (principal: AuthPrincipal, permission: Permission) => principal.user.permissions.includes(permission);

// Managers reach the students of their unit; everyone else reaches the students they support or teach, and those of a case they
// are on the team of.
export class MtssAccessService {
  static isManager(principal: AuthPrincipal) {
    return has(principal, Permission.MTSS_MANAGE);
  }

  // The students a person reaches. A roster that lists inactive students too leaves the active check to its own filter.
  static async reach(principal: AuthPrincipal, activeOnly = true): Promise<Prisma.StudentWhereInput> {
    const base: Prisma.StudentWhereInput = activeOnly ? { is_active: true } : {};
    if (MtssAccessService.isManager(principal)) {
      const scope = await UnitScopeService.of(principal);
      return scope.all ? base : { ...base, class: UnitScopeService.classWhere(scope) };
    }
    const person = principal.claims.sub;
    return {
      ...base,
      OR: [
        { supports: { some: { member_person_id: person } } },
        { class: { teaching_assignments: { some: { member_person_id: person } } } },
        { mtss_cases: { some: { members: { some: { user_id: principal.user.id } } } } },
      ],
    };
  }

  // The classes a person may open in the roster: the classes of the unit for a manager, and for anyone else the classes they
  // teach or hold a supported student in.
  static async classWhere(principal: AuthPrincipal): Promise<Prisma.ClassWhereInput> {
    if (MtssAccessService.isManager(principal)) {
      const scope = await UnitScopeService.of(principal);
      return scope.all ? { is_active: true } : { is_active: true, ...UnitScopeService.classWhere(scope) };
    }
    const person = principal.claims.sub;
    return {
      is_active: true,
      OR: [
        { teaching_assignments: { some: { member_person_id: person } } },
        { students: { some: { is_active: true, supports: { some: { member_person_id: person } } } } },
      ],
    };
  }

  static async inReach(studentId: string, principal: AuthPrincipal): Promise<boolean> {
    return (await prismaClient.student.count({ where: { id: studentId, ...(await MtssAccessService.reach(principal)) } })) > 0;
  }

  // 404 when the student is not there or not active, 403 when they are out of reach.
  static async assertInReach(studentId: string, principal: AuthPrincipal) {
    const student = await prismaClient.student.findFirst({ where: { id: studentId, is_active: true }, select: { id: true } });
    if (!student) throw new ResponseError(404, MtssErrorMessage.STUDENT_NOT_FOUND);
    if (!(await MtssAccessService.inReach(studentId, principal))) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
  }

  // Writing needs MTSS write or manage; the reach of the student is checked apart.
  static canWriteCases(principal: AuthPrincipal) {
    return has(principal, Permission.MTSS_WRITE) || has(principal, Permission.MTSS_MANAGE);
  }

  // A manager of the unit, or someone on the team who may write.
  static canEditCase(teamUserIds: readonly string[], principal: AuthPrincipal) {
    return MtssAccessService.isManager(principal) || (has(principal, Permission.MTSS_WRITE) && teamUserIds.includes(principal.user.id));
  }

  // The people one can pick for a case: active users who may lead it (write or manage) or sit on its team (anyone who reads).
  static peopleWhere(role: "LEAD" | "MEMBER", search: string | undefined): Prisma.UserWhereInput {
    const may: Prisma.UserWhereInput =
      role === "LEAD"
        ? { OR: [{ permissions: { has: Permission.MTSS_WRITE } }, { permissions: { has: Permission.MTSS_MANAGE } }] }
        : { permissions: { has: Permission.MTSS_READ } };
    return {
      status: UserStatus.ACTIVE,
      AND: [may, ...(search ? [{ OR: [{ full_name: { contains: search, mode: "insensitive" as const } }, { email: { contains: search, mode: "insensitive" as const } }] }] : [])],
    };
  }

  // A person who may be lead of a case: one who writes or manages MTSS. Looked up by Central person id.
  static async leadCandidate(personId: string) {
    const user = await prismaClient.user.findUnique({ where: { central_person_id: personId }, select: { id: true, status: true, permissions: true } });
    if (!user || user.status !== UserStatus.ACTIVE) return null;
    return user.permissions.includes(Permission.MTSS_WRITE) || user.permissions.includes(Permission.MTSS_MANAGE) ? user.id : null;
  }

  // A person who may be on the team: anyone who may see MTSS cases.
  static async memberCandidate(personId: string) {
    const user = await prismaClient.user.findUnique({ where: { central_person_id: personId }, select: { id: true, status: true, permissions: true } });
    if (!user || user.status !== UserStatus.ACTIVE) return null;
    return user.permissions.includes(Permission.MTSS_READ) ? user.id : null;
  }
}
