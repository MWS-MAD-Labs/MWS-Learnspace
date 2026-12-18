import { ACADEMIC_CACHE_TTL_SECONDS, CacheKey, cacheKey } from "../constants/cache";
import { Cache } from "../lib/cache";
import { prismaClient } from "../lib/prisma";
import type { SubjectResponse } from "../model/class-model";

export const SUBJECTS_LIST_KEY = cacheKey(CacheKey.ACADEMIC_SUBJECTS, "list");

export class SubjectService {
  static async list(): Promise<SubjectResponse[]> {
    const cached = await Cache.get<SubjectResponse[]>(SUBJECTS_LIST_KEY);
    if (cached) return cached;

    const response = await prismaClient.subject.findMany({ where: { own: false }, select: { id: true, name: true }, orderBy: { name: "asc" } });
    await Cache.set(SUBJECTS_LIST_KEY, response, ACADEMIC_CACHE_TTL_SECONDS);
    return response;
  }
}
