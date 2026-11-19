import { AuthErrorMessage } from "../constants/auth";
import { MtssErrorMessage } from "../constants/mtss";
import { ResponseError } from "../error/response-error";
import { TeacherRole, type Prisma } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import { pagingOf, type MtssClassDetail, type MtssClassRow, type MtssPaging } from "../model/mtss-model";
import type { MtssClassQuery } from "../validation/mtss-validation";
import { MtssAccessService } from "./mtss-access-service";

// The classes the MTSS roster opens on: the classes of a unit for a manager, the classes a teacher works in for everyone else.
export class MtssRosterService {
  static async classes(query: MtssClassQuery, principal: AuthPrincipal): Promise<{ items: MtssClassRow[]; paging: MtssPaging }> {
    const reach = await MtssAccessService.reach(principal);
    const where: Prisma.ClassWhereInput = {
      AND: [await MtssAccessService.classWhere(principal), ...(query.search ? [{ name: { contains: query.search, mode: "insensitive" as const } }] : [])],
    };
    const [total, rows] = await Promise.all([
      prismaClient.class.count({ where }),
      prismaClient.class.findMany({
        where,
        select: {
          id: true,
          name: true,
          grade: { select: { id: true, name: true } },
          teaching_assignments: { where: { role: TeacherRole.HOMEROOM }, select: { member_person_id: true, member_name: true }, orderBy: { member_name: "asc" } },
          // Only the students of the class that this person reaches are counted.
          _count: { select: { students: { where: reach } } },
        },
        orderBy: [{ grade: { name: "asc" } }, { name: "asc" }],
        skip: (query.page - 1) * query.size,
        take: query.size,
      }),
    ]);
    return {
      items: rows.map((row) => ({
        id: row.id,
        name: row.name,
        grade: row.grade,
        student_count: row._count.students,
        homeroom: row.teaching_assignments.map((entry) => ({ person_id: entry.member_person_id, name: entry.member_name })),
      })),
      paging: pagingOf(query.page, query.size, total),
    };
  }

  // 404 when the class is not there or not active, 403 when it is out of reach.
  static async detail(classId: string, principal: AuthPrincipal): Promise<MtssClassDetail> {
    const row = await prismaClient.class.findFirst({
      where: { id: classId, is_active: true },
      select: {
        id: true,
        name: true,
        grade: { select: { id: true, name: true } },
        teaching_assignments: { select: { member_person_id: true, member_name: true, role: true, subject: { select: { name: true } } }, orderBy: [{ role: "asc" }, { member_name: "asc" }] },
      },
    });
    if (!row) throw new ResponseError(404, MtssErrorMessage.CLASS_NOT_FOUND);
    const allowed = await prismaClient.class.count({ where: { AND: [{ id: classId }, await MtssAccessService.classWhere(principal)] } });
    if (allowed === 0) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
    return {
      id: row.id,
      name: row.name,
      grade: row.grade,
      teachers: row.teaching_assignments.map((entry) => ({ person_id: entry.member_person_id, name: entry.member_name, role: entry.role, subject: entry.subject?.name ?? null })),
    };
  }
}
