import { ACADEMIC_CACHE_TTL_SECONDS, CacheKey, cacheKey } from "../constants/cache";
import { Cache } from "../lib/cache";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import { byName, CLASS_INCLUDE, toClassResponse, type ClassResponse } from "../model/class-model";
import { UnitScopeService } from "./unit-scope-service";

export const CLASSES_LIST_KEY = cacheKey(CacheKey.ACADEMIC_CLASSES, "list");
export const classesListKey = (academicYearId?: string) =>
  academicYearId ? cacheKey(CacheKey.ACADEMIC_CLASSES, `year:${academicYearId}`) : CLASSES_LIST_KEY;

// Unit name first (classes without a unit last), then grade, then class.
const compareClasses = (left: ClassResponse, right: ClassResponse) => {
  if ((left.unit === null) !== (right.unit === null)) return left.unit === null ? 1 : -1;
  return (
    (left.unit && right.unit ? byName(left.unit, right.unit) : 0) ||
    byName(left.grade, right.grade) ||
    byName(left, right)
  );
};

export class ClassService {
  // Classes in the user's unit scope, plus the ones they teach or support students in.
  static async list(principal: AuthPrincipal, academicYearId?: string): Promise<ClassResponse[]> {
    const all = await ClassService.listAll(academicYearId);
    const scope = await UnitScopeService.of(principal);
    if (scope.all) return all;

    const personId = principal.claims.sub;
    const [taught, supported] = await Promise.all([
      prismaClient.teachingAssignment.findMany({ where: { member_person_id: personId }, select: { class_id: true } }),
      prismaClient.student.findMany({
        where: { is_active: true, class_id: { not: null }, supports: { some: { member_person_id: personId } } },
        select: { class_id: true },
      }),
    ]);
    const own = new Set([...taught, ...supported].map((row) => row.class_id));
    return all.filter((klass) => UnitScopeService.includesUnit(scope, klass.unit?.id ?? null) || own.has(klass.id));
  }

  private static async listAll(academicYearId?: string): Promise<ClassResponse[]> {
    const key = classesListKey(academicYearId);
    const cached = await Cache.get<ClassResponse[]>(key);
    if (cached) return cached;

    const classes = await prismaClient.class.findMany({
      where: academicYearId ? { academic_year_id: academicYearId } : { is_active: true },
      include: CLASS_INCLUDE,
    });
    const response = classes.map(toClassResponse).sort(compareClasses);
    await Cache.set(key, response, ACADEMIC_CACHE_TTL_SECONDS);
    return response;
  }
}
