import { phaseSelect, ReviewChainService } from "./review-chain-service";
import { SubjectScaleService } from "./subject-scale-service";
import { ReportScaleService } from "./report-scale-service";
import { AuthErrorMessage } from "../constants/auth";
import { ClassReportErrorMessage, ReportScale, ReportSubjectSource } from "../constants/class-report";
import { ResponseError } from "../error/response-error";
import { ReviewKind, TeacherRole } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import type { ClassReportSubjectResponse, ClassSubjectListItem, GradeSetupResponse, GradeSubjectsResponse, ReportWriterResponse } from "../model/class-report-model";
import { Permission } from "../permissions";
import type { SetGradeSubjectsRequest, SetUnitScalesRequest } from "../validation/class-report-validation";
import { ClassAccessService } from "./class-access-service";
import { UnitScopeService } from "./unit-scope-service";
import { ReportSectionService } from "./report-section-service";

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

  // The subjects of a class for the person who sees it, with the pillar and the role of each teacher: for the Subjects tab, which needs no permission of the reports.
  static async listForClass(classId: string, principal: AuthPrincipal): Promise<ClassSubjectListItem[]> {
    await ClassAccessService.assertActiveClass(classId);
    await ClassAccessService.assertCanSee(classId, principal);
    const rows = await ClassSubjectService.compose(classId);
    const pillars = new Map((await prismaClient.subject.findMany({ where: { id: { in: rows.map((row) => row.subject.id) } }, select: { id: true, pillar: true, is_religion_subject: true, religion_coverage_mode: true, religion_codes: true } })).map((row) => [row.id, row]));
    const homeroom = await prismaClient.teachingAssignment.findMany({ where: { class_id: classId, role: { in: [TeacherRole.HOMEROOM, TeacherRole.SUPPORTING_HOMEROOM] } }, select: { member_person_id: true, role: true } });
    const roleOf = (personId: string, source: ReportSubjectSource) => (source === ReportSubjectSource.SUBJECT_TEACHER ? TeacherRole.SUBJECT_TEACHER : (homeroom.find((row) => row.member_person_id === personId)?.role ?? TeacherRole.HOMEROOM));
    return rows.map((row) => ({
      subject: { ...row.subject, pillar: pillars.get(row.subject.id)?.pillar ?? null, is_religion_subject: pillars.get(row.subject.id)?.is_religion_subject ?? false, religion_coverage_mode: pillars.get(row.subject.id)?.religion_coverage_mode ?? "ALL", religion_codes: pillars.get(row.subject.id)?.religion_codes ?? [] },
      grades: row.grades,
      homeroom_held: row.homeroom_held,
      source: row.source,
      writers: row.writers.map((writer) => ({ ...writer, role: roleOf(writer.person_id, row.source) })),
    }));
  }

  // The same without asking who is looking.
  static async compose(classId: string): Promise<ClassReportSubjectResponse[]> {
    const klass = await prismaClient.class.findUniqueOrThrow({ where: { id: classId }, select: { grade: { select: { id: true, name: true } }, additional_grades: { select: { grade: { select: { id: true, name: true } } } } } });
    const grades = [klass.grade, ...klass.additional_grades.map((row) => row.grade)];
    const chosen = await prismaClient.gradeSubject.findMany({ where: { grade_id: { in: grades.map((grade) => grade.id) }, subject: { own: false } }, select: { grade_id: true, scale: true, grade: { select: { id: true, name: true } }, subject: { select: { id: true, name: true, homeroom_held: true, is_religion_subject: true, religion_coverage_mode: true, religion_codes: true } } } });
    const teachers = await prismaClient.teachingAssignment.findMany({
      where: { class_id: classId, role: TeacherRole.SUBJECT_TEACHER, subject_id: { not: null } },
      select: { member_person_id: true, member_name: true, subject: { select: { id: true, name: true, is_religion_subject: true, religion_coverage_mode: true, religion_codes: true } } },
      orderBy: { member_name: "asc" },
    });
    const homeroom = await prismaClient.teachingAssignment.findMany({
      where: { class_id: classId, role: { in: [TeacherRole.HOMEROOM, TeacherRole.SUPPORTING_HOMEROOM] } },
      select: { role: true, member_person_id: true, member_name: true },
      orderBy: { member_name: "asc" },
    });

    const subjects = new Map<string, { id: string; name: string; grades: Map<string, { id: string; name: string }> }>();
    // The subjects Central says the homeroom teachers hold: written by them, whatever subject teachers the class has.
    const held = new Set(chosen.filter((row) => row.subject.homeroom_held).map((row) => row.subject.id));
    // A subject only a teacher of the class has is marked on the scale that needs no choice, until the grade says another.
    const scales = new Map<string, ReportScale>();
    for (const row of chosen) {
      const entry = subjects.get(row.subject.id) ?? { ...row.subject, grades: new Map() };
      entry.grades.set(row.grade.id, row.grade);
      subjects.set(row.subject.id, entry);
      scales.set(row.subject.id, row.scale);
    }
    const writers = new Map<string, ReportWriterResponse[]>();
    for (const row of teachers) {
      if (!row.subject) continue;
      const entry = subjects.get(row.subject.id) ?? { ...row.subject, grades: new Map(grades.map((grade) => [grade.id, grade])) };
      subjects.set(row.subject.id, entry);
      const list = writers.get(row.subject.id) ?? [];
      if (!list.some((writer) => writer.person_id === row.member_person_id)) list.push({ person_id: row.member_person_id, name: row.member_name });
      writers.set(row.subject.id, list);
    }
    // The homeroom teachers write a subject that has no subject teacher; the supporting homeroom teachers write only the ones the homeroom holds.
    const writer = (row: { member_person_id: string; member_name: string }) => ({ person_id: row.member_person_id, name: row.member_name });
    const homeroomWriters = homeroom.filter((row) => row.role === TeacherRole.HOMEROOM).map(writer);
    const heldWriters = homeroom.map(writer);
    const names = await SubjectScaleService.ofClass(classId);
    return [...subjects.values()].sort(byName).map((entry) => {
      const { grades: applicableGrades, ...subject } = entry;
      const own = held.has(subject.id) ? undefined : writers.get(subject.id);
      const scale = scales.get(subject.id) ?? ReportScale.BEGINNER;
      const homeroom_held = held.has(subject.id);
      const level_names = names[scale];
      return own ? { subject, grades: [...applicableGrades.values()], scale, level_names, source: ReportSubjectSource.SUBJECT_TEACHER, writers: own, homeroom_held } : { subject, grades: [...applicableGrades.values()], scale, level_names, source: ReportSubjectSource.HOMEROOM, writers: homeroom_held ? heldWriters : homeroomWriters, homeroom_held };
    });
  }

  // The grades of the units the person manages, each with its subjects, and every subject there is.
  static async setup(principal: AuthPrincipal): Promise<GradeSetupResponse> {
    if (!principal.user.permissions.includes(Permission.REPORT_MANAGE)) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
    const scope = await UnitScopeService.of(principal);
    const where = scope.all ? {} : scope.unitId ? { unit_id: scope.unitId } : { id: { in: [] } };
    const grades = await prismaClient.grade.findMany({
      where,
      select: { id: true, name: true, subjects_central_at: true, unit: { select: { id: true, name: true } }, classes: { where: { is_active: true }, select: { id: true, name: true }, orderBy: { name: "asc" } }, subjects: { select: { scale: true, subject: { select: { id: true, name: true, pillar: true, own: true } } } } },
    });
    const subjects = await prismaClient.subject.findMany({ where: { own: false }, select: { id: true, name: true } });
    const sections = await ReportSectionService.ofGrades(grades.map((grade) => grade.id));
    const units = await prismaClient.unit.findMany({ where: { id: { in: [...new Set(grades.flatMap((grade) => (grade.unit ? [grade.unit.id] : [])))] } }, select: { id: true, name: true, review_phases: phaseSelect, report_scales: { select: { kind: true, levels: true } }, subject_scales: { select: { scale: true, levels: true } } } });
    const gaps = await ReviewChainService.gapsOf(units.map((unit) => unit.id));
    return {
      subjects: subjects.sort(byName),
      units: units.map((unit) => ({ id: unit.id, name: unit.name, phases: ReviewChainService.described(unit.review_phases.filter((row) => row.kind === ReviewKind.CLASS_REPORT), ReviewKind.CLASS_REPORT).phases, chains: ReviewChainService.chains(unit.review_phases, gaps.get(unit.id)), scales: ReportScaleService.all(unit.report_scales), subject_scales: SubjectScaleService.all(unit.subject_scales) })).sort(byName),
      grades: grades
        .map((grade) => ({ id: grade.id, name: grade.name, from_central: grade.subjects_central_at !== null, unit: grade.unit, classes: grade.classes, subjects: grade.subjects.filter((row) => !row.subject.own).map(({ scale, subject: { own: _own, ...subject } }) => ({ ...subject, scale })).sort(byName), sections: sections.get(grade.id) ?? [] }))
        .sort((a, b) => (a.unit?.name ?? "").localeCompare(b.unit?.name ?? "") || a.name.localeCompare(b.name, undefined, { numeric: true })),
    };
  }

  static async forGrade(gradeId: string, principal: AuthPrincipal): Promise<GradeSubjectsResponse> {
    const grade = await ClassSubjectService.gradeInScope(gradeId, principal);
    const rows = await prismaClient.gradeSubject.findMany({ where: { grade_id: gradeId, subject: { own: false } }, select: { scale: true, subject: { select: { id: true, name: true } } } });
    return { grade: { id: grade.id, name: grade.name, from_central: grade.subjects_central_at !== null }, subjects: rows.map((row) => ({ ...row.subject, scale: row.scale })).sort(byName) };
  }

  // The subjects of a grade are replaced as a whole, in one transaction.
  static async setForGrade(gradeId: string, request: SetGradeSubjectsRequest, principal: AuthPrincipal): Promise<GradeSubjectsResponse> {
    const grade = await ClassSubjectService.gradeInScope(gradeId, principal);
    const ids = request.subjects.map((row) => row.subject_id);
    const found = await prismaClient.subject.count({ where: { id: { in: ids }, own: false } });
    if (found !== ids.length) throw new ResponseError(400, ClassReportErrorMessage.SUBJECT_NOT_FOUND);
    // A grade whose subjects Central lists keeps them: only the scale of each is chosen here.
    if (grade.subjects_central_at !== null) {
      const have = new Set((await prismaClient.gradeSubject.findMany({ where: { grade_id: grade.id, subject: { own: false } }, select: { subject_id: true } })).map((row) => row.subject_id));
      if (ids.length !== have.size || !ids.every((id) => have.has(id))) throw new ResponseError(409, ClassReportErrorMessage.GRADE_SUBJECTS_FROM_CENTRAL);
      await prismaClient.$transaction(async (tx) => {
        for (const row of request.subjects) await tx.gradeSubject.update({ where: { grade_id_subject_id: { grade_id: grade.id, subject_id: row.subject_id } }, data: { scale: row.scale } });
      });
      return ClassSubjectService.forGrade(gradeId, principal);
    }
    await prismaClient.$transaction(async (tx) => {
      await tx.gradeSubject.deleteMany({ where: { grade_id: grade.id, subject: { own: false } } });
      if (ids.length > 0) await tx.gradeSubject.createMany({ data: request.subjects.map((row) => ({ grade_id: grade.id, subject_id: row.subject_id, scale: row.scale })) });
    });
    return ClassSubjectService.forGrade(gradeId, principal);
  }

  // The scale of each subject asked for, in every grade of the unit that has it; which subjects a grade has does not change.
  static async setScalesForUnit(unitId: string, request: SetUnitScalesRequest, principal: AuthPrincipal): Promise<{ updated: number }> {
    await ReviewChainService.unitInScope(unitId, principal);
    const ids = request.subjects.map((row) => row.subject_id);
    const held = await prismaClient.gradeSubject.findMany({ where: { subject_id: { in: ids }, grade: { unit_id: unitId } }, select: { subject_id: true }, distinct: ["subject_id"] });
    if (held.length !== ids.length) throw new ResponseError(400, ClassReportErrorMessage.SUBJECT_NOT_FOUND);
    return prismaClient.$transaction(async (tx) => {
      let updated = 0;
      for (const row of request.subjects) updated += (await tx.gradeSubject.updateMany({ where: { subject_id: row.subject_id, grade: { unit_id: unitId } }, data: { scale: row.scale } })).count;
      return { updated };
    });
  }

  // The grade of a unit the person sees; the subjects are chosen by whoever has the permission, for the grades of their own unit.
  static async gradeInScope(gradeId: string, principal: AuthPrincipal) {
    const grade = await prismaClient.grade.findUnique({ where: { id: gradeId }, select: { id: true, name: true, unit_id: true, subjects_central_at: true } });
    if (!grade) throw new ResponseError(404, ClassReportErrorMessage.GRADE_NOT_FOUND);
    if (!principal.user.permissions.includes(Permission.REPORT_MANAGE)) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
    if (!UnitScopeService.includesUnit(await UnitScopeService.of(principal), grade.unit_id)) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
    return grade;
  }
}
