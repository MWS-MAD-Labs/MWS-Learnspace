export enum CacheKey {
  AUTH_PRINCIPAL = "auth:principal",
  ACADEMIC_YEARS = "academic:years",
  ACADEMIC_CLASSES = "academic:classes",
  ACADEMIC_SUBJECTS = "academic:subjects",
  ACADEMIC_STUDENTS = "academic:students",
  SYNC_LOCK = "sync:lock",
}

export const cacheKey = (prefix: CacheKey, id: string) => `${prefix}:${id}`;

export const ACADEMIC_CACHE_TTL_SECONDS = 5 * 60;
