import { ObservationStatus, type Prisma, type TeacherRole } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import type {
  DirectoryStudentItem,
  DirectoryStudentList,
  DirectoryTeacherItem,
  DirectoryTeacherList,
} from "../model/directory-model";
import type { DirectoryStudentQuery, DirectoryTeacherQuery } from "../validation/directory-validation";
import { parseIsoDate, todayIn } from "../utils/date";
import { SCHOOL_TIME_ZONE } from "../constants/attendance";
import { UnitScopeService } from "./unit-scope-service";

const paging = (page: number, size: number, total: number) => ({
  page,
  size,
  total,
  total_pages: Math.max(1, Math.ceil(total / size)),
});

const classWhere = (scopeWhere: Prisma.ClassWhereInput, unitId?: string): Prisma.ClassWhereInput => ({
  AND: [scopeWhere, ...(unitId ? [{ grade: { unit_id: unitId } }] : [])],
});

export class DirectoryService {
  static async students(query: DirectoryStudentQuery, principal: AuthPrincipal): Promise<DirectoryStudentList> {
    const scope = await UnitScopeService.of(principal);
    const unitId = query.unit_id ?? (scope.all ? undefined : scope.unitId ?? undefined);
    const where: Prisma.StudentWhereInput = {
      is_active: true,
      ...(query.search
        ? {
            OR: [
              { full_name: { contains: query.search, mode: "insensitive" } },
              { nick_name: { contains: query.search, mode: "insensitive" } },
              { nis: { contains: query.search, mode: "insensitive" } },
            ],
          }
        : {}),
      ...(query.grade_id ? { grade_id: query.grade_id } : {}),
      ...(query.class_id ? { class_id: query.class_id } : {}),
      ...(unitId ? { grade: { unit_id: unitId } } : !scope.all ? { id: { in: [] } } : {}),
    };
    const [total, rows] = await Promise.all([
      prismaClient.student.count({ where }),
      prismaClient.student.findMany({
        where,
        orderBy: [{ full_name: "asc" }, { id: "asc" }],
        skip: (query.page - 1) * query.size,
        take: query.size,
        include: {
          grade: { select: { id: true, name: true, unit: { select: { id: true, name: true } } } },
          class: { select: { id: true, name: true } },
        },
      }),
    ]);
    const items: DirectoryStudentItem[] = rows.map((student) => ({
      id: student.id,
      full_name: student.full_name,
      nick_name: student.nick_name,
      nis: student.nis,
      grade: student.grade ? { id: student.grade.id, name: student.grade.name } : null,
      class: student.class,
      unit: student.grade?.unit ?? null,
    }));
    return { items, paging: paging(query.page, query.size, total) };
  }

  static async teachers(query: DirectoryTeacherQuery, principal: AuthPrincipal): Promise<DirectoryTeacherList> {
    const scope = await UnitScopeService.of(principal);
    const classes = classWhere(UnitScopeService.classWhere(scope), query.unit_id);
    const [teaching, supports, observations] = await Promise.all([
      prismaClient.teachingAssignment.findMany({
        where: { class: { is_active: true, ...classes } },
        select: {
          member_person_id: true,
          member_name: true,
          member_email: true,
          role: true,
          subject: { select: { name: true } },
          class: { select: { name: true, grade: { select: { unit: { select: { id: true, name: true } } } } } },
        },
      }),
      prismaClient.studentSupport.findMany({
        where: { student: { is_active: true, class: { is_active: true, ...classes } } },
        select: {
          member_person_id: true,
          member_name: true,
          member_email: true,
          student_id: true,
          student: { select: { class: { select: { grade: { select: { unit: { select: { id: true, name: true } } } } } } } },
        },
      }),
      prismaClient.observationAssignment.findMany({
        where: { student: { is_active: true, class: { is_active: true, ...classes } } },
        select: { assigned_to_person_id: true, status: true, due_date: true },
      }),
    ]);

    const rows = new Map<string, DirectoryTeacherItem>();
    const ensure = (personId: string, name: string, email: string) => {
      const found = rows.get(personId);
      if (found) return found;
      const item: DirectoryTeacherItem = {
        person_id: personId,
        name,
        email,
        units: [],
        assignments: [],
        supported_students: 0,
        waiting: 0,
        in_progress: 0,
        overdue: 0,
        completed: 0,
      };
      rows.set(personId, item);
      return item;
    };
    const addUnit = (teacher: DirectoryTeacherItem, unit: { id: string; name: string } | null | undefined) => {
      if (unit && !teacher.units.some((item) => item.id === unit.id)) teacher.units.push(unit);
    };
    for (const row of teaching) {
      const teacher = ensure(row.member_person_id, row.member_name, row.member_email);
      addUnit(teacher, row.class.grade.unit);
      teacher.assignments.push({ class_name: row.class.name, role: row.role as TeacherRole, subject: row.subject?.name ?? null });
    }
    const supported = new Map<string, Set<string>>();
    for (const row of supports) {
      const teacher = ensure(row.member_person_id, row.member_name, row.member_email);
      addUnit(teacher, row.student.class?.grade.unit);
      const students = supported.get(row.member_person_id) ?? new Set<string>();
      students.add(row.student_id);
      supported.set(row.member_person_id, students);
    }
    const today = parseIsoDate(todayIn(SCHOOL_TIME_ZONE));
    for (const row of observations) {
      const teacher = rows.get(row.assigned_to_person_id);
      if (!teacher) continue;
      if (row.status === ObservationStatus.PENDING) teacher.waiting += 1;
      if (row.status === ObservationStatus.IN_PROGRESS) teacher.in_progress += 1;
      if (row.status === ObservationStatus.COMPLETED) teacher.completed += 1;
      if ((row.status === ObservationStatus.PENDING || row.status === ObservationStatus.IN_PROGRESS) && row.due_date < today) teacher.overdue += 1;
    }
    for (const [personId, students] of supported) rows.get(personId)!.supported_students = students.size;
    let items = [...rows.values()]
      .filter((teacher) => !query.search || `${teacher.name} ${teacher.email}`.toLowerCase().includes(query.search.toLowerCase()))
      .map((teacher) => ({
        ...teacher,
        units: teacher.units.sort((a, b) => a.name.localeCompare(b.name)),
        assignments: teacher.assignments.sort((a, b) => a.class_name.localeCompare(b.class_name) || a.role.localeCompare(b.role)),
      }))
      .sort((a, b) => b.overdue - a.overdue || b.waiting + b.in_progress - (a.waiting + a.in_progress) || a.name.localeCompare(b.name));
    const total = items.length;
    items = items.slice((query.page - 1) * query.size, query.page * query.size);
    return { items, paging: paging(query.page, query.size, total) };
  }
}
