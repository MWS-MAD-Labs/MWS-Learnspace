import { ACADEMIC_CACHE_TTL_SECONDS, CacheKey, cacheKey } from "../constants/cache";
import { Cache } from "../lib/cache";
import { ClassReportErrorMessage } from "../constants/class-report";
import { ResponseError } from "../error/response-error";
import { prismaClient } from "../lib/prisma";
import type { SubjectResponse } from "../model/class-model";
import type { SubjectByReligionRequest } from "../validation/class-report-validation";

export const SUBJECTS_LIST_KEY = cacheKey(CacheKey.ACADEMIC_SUBJECTS, "list");

export class SubjectService {
  static async list(): Promise<SubjectResponse[]> {
    const cached = await Cache.get<SubjectResponse[]>(SUBJECTS_LIST_KEY);
    if (cached) return cached;

    const response = await prismaClient.subject.findMany({ where: { own: false }, select: { id: true, name: true }, orderBy: { name: "asc" } });
    await Cache.set(SUBJECTS_LIST_KEY, response, ACADEMIC_CACHE_TTL_SECONDS);
    return response;
  }

  // A subject written per religion is so in every unit and grade: the flag is the subject's own.
  static async setByReligion(subjectId: string, request: SubjectByReligionRequest): Promise<{ id: string; name: string; by_religion: boolean }> {
    const found = await prismaClient.subject.findUnique({ where: { id: subjectId }, select: { id: true } });
    if (!found) throw new ResponseError(404, ClassReportErrorMessage.SUBJECT_NOT_FOUND);
    return prismaClient.subject.update({ where: { id: subjectId }, data: { by_religion: request.by_religion }, select: { id: true, name: true, by_religion: true } });
  }
}
