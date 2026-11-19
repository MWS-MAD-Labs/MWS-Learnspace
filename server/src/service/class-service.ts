import { ACADEMIC_CACHE_TTL_SECONDS, CacheKey, cacheKey } from "../constants/cache";
import { Cache } from "../lib/cache";
import { TeacherRole } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import { byName, CLASS_INCLUDE, toClassResponse, type ClassListItem, type ClassResponse } from "../model/class-model";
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
  static async list(principal: AuthPrincipal, academicYearId?: string): Promise<ClassListItem[]> {
    return ClassService.withDetails(await ClassService.visible(principal, academicYearId));
  }

  // Counts and homeroom teachers change with every sync, so they are read fresh and not kept with the cached list.
  private static async withDetails(classes: ClassResponse[]): Promise<ClassListItem[]> {
    if (classes.length === 0) return [];
    const ids = classes.map((klass) => klass.id);
    const [counts, homeroom] = await Promise.all([
      prismaClient.student.groupBy({ by: ["class_id"], where: { class_id: { in: ids }, is_active: true }, _count: { _all: true } }),
      prismaClient.teachingAssignment.findMany({
        where: { class_id: { in: ids }, role: TeacherRole.HOMEROOM },
        select: { class_id: true, member_person_id: true, member_name: true },
        orderBy: [{ member_name: "asc" }, { member_person_id: "asc" }],
      }),
    ]);
    const countOf = new Map(counts.map((row) => [row.class_id, row._count._all]));
    return classes.map((klass) => ({
      ...klass,
      student_count: countOf.get(klass.id) ?? 0,
      homeroom: homeroom.filter((row) => row.class_id === klass.id).map((row) => ({ person_id: row.member_person_id, name: row.member_name })),
    }));
  }

  private static async visible(principal: AuthPrincipal, academicYearId?: string): Promise<ClassResponse[]> {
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
