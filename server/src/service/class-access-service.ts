import { AcademicErrorMessage } from "../constants/academic";
import { AuthErrorMessage } from "../constants/auth";
import { ResponseError } from "../error/response-error";
import { TeacherRole } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import { Permission } from "../permissions";
import { UnitScopeService } from "./unit-scope-service";

const HOMEROOM_ROLES: readonly TeacherRole[] = [TeacherRole.HOMEROOM, TeacherRole.SUPPORTING_HOMEROOM];

// Every student of the class, or only some of them.
export type StudentScope = { all: true } | { all: false; ids: ReadonlySet<string> };

// null means none at all. Initial submissions and correction requests have separate scopes.
export type AttendanceAccess = { visible: StudentScope | null; editable: StudentScope | null; correctable: StudentScope | null };

const ALL_STUDENTS: StudentScope = { all: true };

export const inScope = (scope: StudentScope | null, studentId: string) =>
  scope !== null && (scope.all || scope.ids.has(studentId));

// Who may see or change data of one class. Permissions say what a user may do;
// Central assignments say which class or students. Teachers are matched by person id.
export class ClassAccessService {
  static async assertActiveClass(classId: string) {
    const klass = await prismaClient.class.findUnique({ where: { id: classId }, select: { is_active: true } });
    if (!klass?.is_active) throw new ResponseError(404, AcademicErrorMessage.CLASS_NOT_FOUND);
  }

  // The class is in a unit the user sees through the see-all permissions.
  private static async inUnitScope(classId: string, principal: AuthPrincipal) {
    return UnitScopeService.classInScope(await UnitScopeService.of(principal), classId);
  }

  // Any teacher of the class, or anyone allowed to see every class of its unit.
  static async assertCanSee(classId: string, principal: AuthPrincipal) {
    if (
      principal.user.permissions.includes(Permission.STUDENTS_READ_ALL) &&
      (await ClassAccessService.inUnitScope(classId, principal))
    ) {
      return;
    }
    const assignments = await prismaClient.teachingAssignment.count({
      where: { class_id: classId, member_person_id: principal.claims.sub },
    });
    if (assignments === 0) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
  }

  // Rights add up: a subject teacher who also supports one student sees the class
  // but records only that student.
  static async attendanceAccess(classId: string, principal: AuthPrincipal): Promise<AttendanceAccess> {
    const { permissions } = principal.user;
    const wide = [Permission.ATTENDANCE_MANAGE, Permission.ATTENDANCE_READ, Permission.STUDENTS_READ_ALL].some((key) =>
      permissions.includes(key),
    );
    const inUnit = wide && (await ClassAccessService.inUnitScope(classId, principal));
    if (inUnit && permissions.includes(Permission.ATTENDANCE_MANAGE)) {
      return { visible: ALL_STUDENTS, editable: ALL_STUDENTS, correctable: ALL_STUDENTS };
    }

    const personId = principal.claims.sub;
    const [assignments, supported] = await Promise.all([
      prismaClient.teachingAssignment.findMany({ where: { class_id: classId, member_person_id: personId }, select: { role: true } }),
      prismaClient.student.findMany({
        where: { class_id: classId, is_active: true, supports: { some: { member_person_id: personId } } },
        select: { id: true },
      }),
    ]);
    const supportedScope: StudentScope | null =
      supported.length > 0 ? { all: false, ids: new Set(supported.map((student) => student.id)) } : null;
    const seesEveryClass =
      inUnit && [Permission.ATTENDANCE_READ, Permission.STUDENTS_READ_ALL].some((key) => permissions.includes(key));
    const seesClass = assignments.length > 0 || seesEveryClass;
    const isHomeroom = assignments.some((assignment) => HOMEROOM_ROLES.includes(assignment.role));
    const canRecord = permissions.includes(Permission.ATTENDANCE_RECORD);

    return {
      visible: seesClass ? ALL_STUDENTS : supportedScope,
      editable: !canRecord ? null : isHomeroom ? ALL_STUDENTS : supportedScope,
      correctable: !canRecord ? null : isHomeroom ? ALL_STUDENTS : supportedScope,
    };
  }
}
