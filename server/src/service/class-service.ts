import { ACADEMIC_CACHE_TTL_SECONDS, CacheKey, cacheKey } from "../constants/cache";
import { Cache } from "../lib/cache";
import { prismaClient } from "../lib/prisma";
import { byName, CLASS_INCLUDE, toClassResponse, type ClassResponse } from "../model/class-model";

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
  static async list(academicYearId?: string): Promise<ClassResponse[]> {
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
