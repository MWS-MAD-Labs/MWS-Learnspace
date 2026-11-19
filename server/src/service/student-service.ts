import { ACADEMIC_CACHE_TTL_SECONDS, CacheKey, cacheKey } from "../constants/cache";
import { Cache } from "../lib/cache";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import type { ClassTeacherResponse } from "../model/roster-model";
import { Permission } from "../permissions";
import type { RosterQuery } from "../validation/roster-validation";
import {
  ROSTER_INCLUDE,
  SUPPORTED_STUDENT_INCLUDE,
  toStudentResponse,
  toSupportedStudentResponse,
  type StudentResponse,
  type SupportedStudentResponse,
} from "../model/student-model";
import { ClassAccessService } from "./class-access-service";
import { StudentRosterService } from "./student-roster-service";

export const STUDENT_ROSTER_PREFIX = `${CacheKey.ACADEMIC_STUDENTS}:`;

export class StudentService {
  // The student list of a class: filtered, sorted by NIS and paged. A person who may read MTSS also gets how long each student
  // has had an open case.
  static async rosterForClass(classId: string, query: RosterQuery, principal: AuthPrincipal) {
    await ClassAccessService.assertActiveClass(classId);
    const reach = await ClassAccessService.rosterScope(classId, principal);
    return StudentRosterService.list(reach, query, { personId: principal.claims.sub, withDuration: principal.user.permissions.includes(Permission.MTSS_READ) });
  }

  // The teachers of a class, for whoever may list its students.
  static async teachersOfClass(classId: string, principal: AuthPrincipal): Promise<ClassTeacherResponse[]> {
    await ClassAccessService.assertActiveClass(classId);
    await ClassAccessService.rosterScope(classId, principal);
    const rows = await prismaClient.teachingAssignment.findMany({
      where: { class_id: classId },
      select: { member_person_id: true, member_name: true, role: true, subject: { select: { name: true } } },
      orderBy: [{ role: "asc" }, { member_name: "asc" }],
    });
    return rows.map((row) => ({ person_id: row.member_person_id, name: row.member_name, role: row.role, subject: row.subject?.name ?? null }));
  }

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
