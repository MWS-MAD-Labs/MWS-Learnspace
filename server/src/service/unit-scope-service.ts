import type { Prisma } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import { Permission } from "../permissions";

// Which units a user sees through the see-all permissions. Teaching assignments are not limited by it.
// unitId null: the user has no unit, or Learnspace does not know it, so nothing is in scope.
export type UnitScope = { all: true } | { all: false; unitId: string | null };

const ALL_UNITS: UnitScope = { all: true };

// Rule AS-8: without a scope permission the reach stays narrow, the user's own unit.
export class UnitScopeService {
  static async of(principal: AuthPrincipal): Promise<UnitScope> {
    const { permissions, unit_central_id } = principal.user;
    if (permissions.includes(Permission.SCOPE_ORGANIZATION)) return ALL_UNITS;
    if (!unit_central_id) return { all: false, unitId: null };
    const unit = await prismaClient.unit.findUnique({ where: { central_id: unit_central_id }, select: { id: true } });
    return { all: false, unitId: unit?.id ?? null };
  }

  // Prisma filter for classes. Classes whose grade has no unit are only in the scope of everyone.
  static classWhere(scope: UnitScope): Prisma.ClassWhereInput {
    if (scope.all) return {};
    return scope.unitId ? { grade: { unit_id: scope.unitId } } : { id: { in: [] } };
  }

  static includesUnit(scope: UnitScope, unitId: string | null): boolean {
    return scope.all || (unitId !== null && unitId === scope.unitId);
  }

  static async classInScope(scope: UnitScope, classId: string): Promise<boolean> {
    if (scope.all) return true;
    return (await prismaClient.class.count({ where: { id: classId, ...UnitScopeService.classWhere(scope) } })) > 0;
  }
}
