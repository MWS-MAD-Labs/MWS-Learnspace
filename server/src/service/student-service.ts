import { ACADEMIC_CACHE_TTL_SECONDS, CacheKey, cacheKey } from "../constants/cache";
import { Cache } from "../lib/cache";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import {
  ROSTER_INCLUDE,
  SUPPORTED_STUDENT_INCLUDE,
  toStudentResponse,
  toSupportedStudentResponse,
  type StudentResponse,
  type SupportedStudentResponse,
} from "../model/student-model";
import { ClassAccessService } from "./class-access-service";

export const STUDENT_ROSTER_PREFIX = `${CacheKey.ACADEMIC_STUDENTS}:`;

export class StudentService {
  // Access and class status are checked on every call; only the list is cached.
  static async listForClass(classId: string, principal: AuthPrincipal): Promise<StudentResponse[]> {
    await ClassAccessService.assertActiveClass(classId);
    await ClassAccessService.assertCanSee(classId, principal);

    const key = cacheKey(CacheKey.ACADEMIC_STUDENTS, classId);
    const cached = await Cache.get<StudentResponse[]>(key);
    if (cached) return cached;

    const students = await prismaClient.student.findMany({
      where: { class_id: classId, is_active: true },
      include: ROSTER_INCLUDE,
      orderBy: { full_name: "asc" },
    });
    const response = students.map(toStudentResponse);
    await Cache.set(key, response, ACADEMIC_CACHE_TTL_SECONDS);
    return response;
  }

  // Students the signed-in special education teacher supports, matched by Central person id.
  static async listSupported(centralPersonId: string): Promise<SupportedStudentResponse[]> {
    const students = await prismaClient.student.findMany({
      where: { is_active: true, supports: { some: { member_person_id: centralPersonId } } },
      include: SUPPORTED_STUDENT_INCLUDE,
      orderBy: { full_name: "asc" },
    });
    return students.map(toSupportedStudentResponse);
  }
}
