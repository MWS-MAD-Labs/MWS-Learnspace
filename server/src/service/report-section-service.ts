import { randomUUID } from "node:crypto";
import { ClassReportErrorMessage } from "../constants/class-report";
import { LIMITS } from "../constants/limits";
import { ResponseError } from "../error/response-error";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import type { ReportSectionResponse } from "../model/class-report-model";
import type { OrderReportSectionsRequest, SaveReportSectionRequest } from "../validation/class-report-validation";
import { ClassSubjectService } from "./class-subject-service";

const sectionSelect = {
  id: true,
  grade_id: true,
  position: true,
  subject: { select: { id: true, name: true, by_religion: true } },
  covers: { select: { subject: { select: { id: true, name: true, pillar: true } } } },
} as const;

const keyOf = (name: string) => name.trim().replace(/\s+/g, " ").toLowerCase();

// The parts of the Monthly report of a grade, set in Report Setup. Each keeps its words on a subject of its own, so the report handles it as a subject.
export class ReportSectionService {
  // The sections of the grades asked for, in the order they are read.
  static async ofGrades(gradeIds: string[]): Promise<Map<string, ReportSectionResponse[]>> {
    const rows = await prismaClient.reportSection.findMany({ where: { grade_id: { in: gradeIds } }, orderBy: { position: "asc" }, select: sectionSelect });
    const scales = await prismaClient.gradeSubject.findMany({ where: { subject_id: { in: rows.map((row) => row.subject.id) } }, select: { grade_id: true, subject_id: true, scale: true } });
    const scaleOf = new Map(scales.map((row) => [`${row.grade_id}:${row.subject_id}`, row.scale]));
    const byGrade = new Map<string, ReportSectionResponse[]>();
    for (const row of rows) {
      const scale = scaleOf.get(`${row.grade_id}:${row.subject.id}`);
      if (!scale) continue;
      const list = byGrade.get(row.grade_id) ?? [];
      list.push({
        id: row.id,
        subject_id: row.subject.id,
        name: row.subject.name,
        scale,
        by_religion: row.subject.by_religion,
        position: row.position,
        subjects: row.covers.map((cover) => cover.subject).sort((a, b) => a.name.localeCompare(b.name)),
      });
      byGrade.set(row.grade_id, list);
    }
    return byGrade;
  }

  static async forGrade(gradeId: string): Promise<ReportSectionResponse[]> {
    return (await ReportSectionService.ofGrades([gradeId])).get(gradeId) ?? [];
  }

  static async create(gradeId: string, request: SaveReportSectionRequest, principal: AuthPrincipal): Promise<ReportSectionResponse[]> {
    const grade = await ClassSubjectService.gradeInScope(gradeId, principal);
    const others = await ReportSectionService.forGrade(grade.id);
    if (others.length >= LIMITS.REPORT_SECTIONS_MAX) throw new ResponseError(409, ClassReportErrorMessage.SECTIONS_FULL);
    await ReportSectionService.check(grade.id, request, others);
    const id = randomUUID();
    const position = others.reduce((max, row) => Math.max(max, row.position), -1) + 1;
    await prismaClient.$transaction(async (tx) => {
      const subject = await tx.subject.create({ data: { name_key: `section:${id}`, name: request.name, by_religion: request.by_religion, own: true, synced_at: new Date() }, select: { id: true } });
      await tx.reportSection.create({ data: { id, grade_id: grade.id, subject_id: subject.id, position } });
      if (request.subject_ids.length > 0) await tx.reportSectionSubject.createMany({ data: request.subject_ids.map((subject_id) => ({ section_id: id, subject_id })) });
      await tx.gradeSubject.create({ data: { grade_id: grade.id, subject_id: subject.id, scale: request.scale } });
    });
    return ReportSectionService.forGrade(grade.id);
  }

  static async update(sectionId: string, request: SaveReportSectionRequest, principal: AuthPrincipal): Promise<ReportSectionResponse[]> {
    const section = await ReportSectionService.inScope(sectionId, principal);
    const others = (await ReportSectionService.forGrade(section.grade_id)).filter((row) => row.id !== section.id);
    await ReportSectionService.check(section.grade_id, request, others);
    await prismaClient.$transaction(async (tx) => {
      await tx.subject.update({ where: { id: section.subject_id }, data: { name: request.name, by_religion: request.by_religion } });
      await tx.gradeSubject.upsert({
        where: { grade_id_subject_id: { grade_id: section.grade_id, subject_id: section.subject_id } },
        create: { grade_id: section.grade_id, subject_id: section.subject_id, scale: request.scale },
        update: { scale: request.scale },
      });
      await tx.reportSectionSubject.deleteMany({ where: { section_id: section.id } });
      if (request.subject_ids.length > 0) await tx.reportSectionSubject.createMany({ data: request.subject_ids.map((subject_id) => ({ section_id: section.id, subject_id })) });
    });
    return ReportSectionService.forGrade(section.grade_id);
  }

  // The section leaves the grade; its subject stays, so the reports already written with it keep their words.
  static async remove(sectionId: string, principal: AuthPrincipal): Promise<ReportSectionResponse[]> {
    const section = await ReportSectionService.inScope(sectionId, principal);
    await prismaClient.$transaction(async (tx) => {
      await tx.reportSection.delete({ where: { id: section.id } });
      await tx.gradeSubject.deleteMany({ where: { grade_id: section.grade_id, subject_id: section.subject_id } });
    });
    return ReportSectionService.forGrade(section.grade_id);
  }

  static async order(gradeId: string, request: OrderReportSectionsRequest, principal: AuthPrincipal): Promise<ReportSectionResponse[]> {
    const grade = await ClassSubjectService.gradeInScope(gradeId, principal);
    const have = await prismaClient.reportSection.findMany({ where: { grade_id: grade.id }, select: { id: true } });
    const ids = new Set(have.map((row) => row.id));
    if (request.ids.length !== ids.size || !request.ids.every((id) => ids.has(id))) throw new ResponseError(400, ClassReportErrorMessage.SECTION_ORDER_MISMATCH);
    await prismaClient.$transaction(async (tx) => {
      for (const [position, id] of request.ids.entries()) await tx.reportSection.update({ where: { id }, data: { position } });
    });
    return ReportSectionService.forGrade(grade.id);
  }

  private static async inScope(sectionId: string, principal: AuthPrincipal) {
    const section = await prismaClient.reportSection.findUnique({ where: { id: sectionId }, select: { id: true, grade_id: true, subject_id: true } });
    if (!section) throw new ResponseError(404, ClassReportErrorMessage.REPORT_SECTION_NOT_FOUND);
    await ClassSubjectService.gradeInScope(section.grade_id, principal);
    return section;
  }

  // The name is one of its own in the grade; the subjects covered are subjects of the grade from Central.
  private static async check(gradeId: string, request: SaveReportSectionRequest, others: ReportSectionResponse[]) {
    if (others.some((row) => keyOf(row.name) === keyOf(request.name))) throw new ResponseError(409, ClassReportErrorMessage.SECTION_NAME_TAKEN);
    if (request.subject_ids.length === 0) return;
    const found = await prismaClient.gradeSubject.count({ where: { grade_id: gradeId, subject_id: { in: request.subject_ids }, subject: { own: false } } });
    if (found !== request.subject_ids.length) throw new ResponseError(400, ClassReportErrorMessage.SECTION_SUBJECT_NOT_IN_GRADE);
  }
}
