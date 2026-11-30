import { AuthErrorMessage } from "../constants/auth";
import { ClassReportErrorMessage, ReportScale, ReportSubjectSource } from "../constants/class-report";
import { ResponseError } from "../error/response-error";
import { TeacherRole } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import type { ClassReportSubjectResponse, GradeSetupResponse, GradeSubjectsResponse, ReportWriterResponse } from "../model/class-report-model";
import { Permission } from "../permissions";
import type { SetGradeSubjectsRequest } from "../validation/class-report-validation";
import { ClassAccessService } from "./class-access-service";
import { UnitScopeService } from "./unit-scope-service";

const byName = (left: { name: string }, right: { name: string }) => left.name.localeCompare(right.name);

// The subjects of a grade for the class monthly reports, and who writes each in a class.
export class ClassSubjectService {
  // The subjects of a class: those chosen for its grade and those a subject teacher of the class has. A subject with a subject teacher in the class is
  // written by those teachers; the others by the homeroom teachers of the class. A class with no subject teacher at all has the homeroom teachers
  // write every subject of its grade.
  static async forClass(classId: string, principal: AuthPrincipal): Promise<ClassReportSubjectResponse[]> {
    await ClassAccessService.assertActiveClass(classId);
    await ClassAccessService.assertCanSee(classId, principal);
    return ClassSubjectService.compose(classId);
  }

  // The same without asking who is looking.
  static async compose(classId: string): Promise<ClassReportSubjectResponse[]> {
    const klass = await prismaClient.class.findUniqueOrThrow({ where: { id: classId }, select: { grade_id: true } });
    const chosen = await prismaClient.gradeSubject.findMany({ where: { grade_id: klass.grade_id }, select: { scale: true, subject: { select: { id: true, name: true } } } });
    const teachers = await prismaClient.teachingAssignment.findMany({
      where: { class_id: classId, role: TeacherRole.SUBJECT_TEACHER, subject_id: { not: null } },
      select: { member_person_id: true, member_name: true, subject: { select: { id: true, name: true } } },
      orderBy: { member_name: "asc" },
    });
    const homeroom = await prismaClient.teachingAssignment.findMany({
      where: { class_id: classId, role: TeacherRole.HOMEROOM },
      select: { member_person_id: true, member_name: true },
      orderBy: { member_name: "asc" },
    });

    const subjects = new Map<string, { id: string; name: string }>();
    // A subject only a teacher of the class has is marked on the scale that needs no choice, until the grade says another.
    const scales = new Map<string, ReportScale>();
    for (const row of chosen) {
      subjects.set(row.subject.id, row.subject);
      scales.set(row.subject.id, row.scale);
    }
    const writers = new Map<string, ReportWriterResponse[]>();
    for (const row of teachers) {
      if (!row.subject) continue;
      subjects.set(row.subject.id, row.subject);
      const list = writers.get(row.subject.id) ?? [];
      if (!list.some((writer) => writer.person_id === row.member_person_id)) list.push({ person_id: row.member_person_id, name: row.member_name });
      writers.set(row.subject.id, list);
    }
    const homeroomWriters = homeroom.map((row) => ({ person_id: row.member_person_id, name: row.member_name }));
    return [...subjects.values()].sort(byName).map((subject) => {
      const own = writers.get(subject.id);
      const scale = scales.get(subject.id) ?? ReportScale.BEGINNER;
      return own ? { subject, scale, source: ReportSubjectSource.SUBJECT_TEACHER, writers: own } : { subject, scale, source: ReportSubjectSource.HOMEROOM, writers: homeroomWriters };
    });
  }

  // The grades of the units the person manages, each with its subjects, and every subject there is.
  static async setup(principal: AuthPrincipal): Promise<GradeSetupResponse> {
    if (!principal.user.permissions.includes(Permission.REPORT_MANAGE)) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
    const scope = await UnitScopeService.of(principal);
    const where = scope.all ? {} : scope.unitId ? { unit_id: scope.unitId } : { id: { in: [] } };
    const grades = await prismaClient.grade.findMany({
      where,
      select: { id: true, name: true, unit: { select: { id: true, name: true } }, subjects: { select: { scale: true, subject: { select: { id: true, name: true } } } } },
    });
    const subjects = await prismaClient.subject.findMany({ select: { id: true, name: true } });
    return {
      subjects: subjects.sort(byName),
      grades: grades
        .map((grade) => ({ id: grade.id, name: grade.name, unit: grade.unit, subjects: grade.subjects.map((row) => ({ ...row.subject, scale: row.scale })).sort(byName) }))
        .sort((a, b) => (a.unit?.name ?? "").localeCompare(b.unit?.name ?? "") || a.name.localeCompare(b.name, undefined, { numeric: true })),
    };
  }

  static async forGrade(gradeId: string, principal: AuthPrincipal): Promise<GradeSubjectsResponse> {
    const grade = await ClassSubjectService.gradeInScope(gradeId, principal);
    const rows = await prismaClient.gradeSubject.findMany({ where: { grade_id: gradeId }, select: { scale: true, subject: { select: { id: true, name: true } } } });
    return { grade: { id: grade.id, name: grade.name }, subjects: rows.map((row) => ({ ...row.subject, scale: row.scale })).sort(byName) };
  }

  // The subjects of a grade are replaced as a whole, in one transaction.
  static async setForGrade(gradeId: string, request: SetGradeSubjectsRequest, principal: AuthPrincipal): Promise<GradeSubjectsResponse> {
    const grade = await ClassSubjectService.gradeInScope(gradeId, principal);
    const ids = request.subjects.map((row) => row.subject_id);
    const found = await prismaClient.subject.count({ where: { id: { in: ids } } });
    if (found !== ids.length) throw new ResponseError(400, ClassReportErrorMessage.SUBJECT_NOT_FOUND);
    await prismaClient.$transaction(async (tx) => {
      await tx.gradeSubject.deleteMany({ where: { grade_id: grade.id } });
      if (ids.length > 0) await tx.gradeSubject.createMany({ data: request.subjects.map((row) => ({ grade_id: grade.id, subject_id: row.subject_id, scale: row.scale })) });
    });
    return ClassSubjectService.forGrade(gradeId, principal);
  }

  // The grade of a unit the person sees; the subjects are chosen by whoever has the permission, for the grades of their own unit.
  private static async gradeInScope(gradeId: string, principal: AuthPrincipal) {
    const grade = await prismaClient.grade.findUnique({ where: { id: gradeId }, select: { id: true, name: true, unit_id: true } });
    if (!grade) throw new ResponseError(404, ClassReportErrorMessage.GRADE_NOT_FOUND);
    if (!principal.user.permissions.includes(Permission.REPORT_MANAGE)) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
    if (!UnitScopeService.includesUnit(await UnitScopeService.of(principal), grade.unit_id)) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
    return grade;
  }
}
