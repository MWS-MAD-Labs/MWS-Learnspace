import { ACADEMIC_CACHE_TTL_SECONDS, CacheKey, cacheKey } from "../constants/cache";
import { Cache } from "../lib/cache";
import { prismaClient } from "../lib/prisma";
import { toAcademicYearResponse, type AcademicYearResponse } from "../model/academic-year-model";

export const ACADEMIC_YEARS_LIST_KEY = cacheKey(CacheKey.ACADEMIC_YEARS, "list");

export class AcademicYearService {
  static async list(): Promise<AcademicYearResponse[]> {
    const cached = await Cache.get<AcademicYearResponse[]>(ACADEMIC_YEARS_LIST_KEY);
    if (cached) return cached;

    const years = await prismaClient.academicYear.findMany({
      include: { semesters: { orderBy: { position: "asc" } } },
      orderBy: [{ is_active: "desc" }, { start_date: "desc" }],
    });
    const response = years.map(toAcademicYearResponse);
    await Cache.set(ACADEMIC_YEARS_LIST_KEY, response, ACADEMIC_CACHE_TTL_SECONDS);
    return response;
  }
}
