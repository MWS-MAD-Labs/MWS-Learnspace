import { ClassNarrativeErrorMessage } from "../constants/class-narrative";
import { SCALE_LEVEL_NAMES } from "../constants/class-report";
import { ResponseError } from "../error/response-error";
import { ClassReportKind, Prisma, ReportScale } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import type { SubjectScaleResponse } from "../model/class-report-model";
import type { SetSubjectScaleRequest } from "../validation/class-narrative-validation";
import { ReviewChainService } from "./review-chain-service";

export const SUBJECT_SCALES = [ReportScale.BEGINNER, ReportScale.EXPLORING] as const;

export type SubjectScaleNames = Record<ReportScale, string[]>;
type ScaleRow = { scale: ReportScale; levels: unknown };

const isNames = (value: unknown): value is string[] => Array.isArray(value) && value.length > 0 && value.every((name) => typeof name === "string");

// The names of the levels of each subject scale in a unit, lowest first; the default three where the unit has not named its own.
export class SubjectScaleService {
  static read(rows: ScaleRow[] | undefined, scale: ReportScale): string[] {
    const own = rows?.find((row) => row.scale === scale)?.levels;
    return isNames(own) ? own : [...SCALE_LEVEL_NAMES[scale]];
  }

  static all(rows: ScaleRow[] | undefined): SubjectScaleResponse[] {
    return SUBJECT_SCALES.map((scale) => ({ scale, levels: SubjectScaleService.read(rows, scale) }));
  }

  static names(rows: ScaleRow[] | undefined): SubjectScaleNames {
    return Object.fromEntries(SUBJECT_SCALES.map((scale) => [scale, SubjectScaleService.read(rows, scale)])) as SubjectScaleNames;
  }

  static async ofUnit(unitId: string | null): Promise<SubjectScaleNames> {
    return SubjectScaleService.names(unitId ? await prismaClient.subjectScaleSet.findMany({ where: { unit_id: unitId }, select: { scale: true, levels: true } }) : []);
  }

  static async ofClass(classId: string): Promise<SubjectScaleNames> {
    const klass = await prismaClient.class.findUniqueOrThrow({ where: { id: classId }, select: { grade: { select: { unit_id: true } } } });
    return SubjectScaleService.ofUnit(klass.grade.unit_id);
  }

  // Kept names read back: an approved narrative keeps the ones it was approved with.
  static kept(value: unknown): SubjectScaleNames | null {
    if (!value || typeof value !== "object") return null;
    const own = value as Record<string, unknown>;
    return SUBJECT_SCALES.every((scale) => isNames(own[scale])) ? (own as SubjectScaleNames) : null;
  }

  // The names a report of a class uses: those its narrative was approved with, else the ones of the unit now.
  static async forReport(classId: string, kind: ClassReportKind, month: Date): Promise<SubjectScaleNames> {
    const narrative = await prismaClient.classNarrative.findUnique({ where: { class_id_kind_month: { class_id: classId, kind, month } }, select: { subject_scales: true } });
    return SubjectScaleService.kept(narrative?.subject_scales) ?? SubjectScaleService.ofClass(classId);
  }

  static async forReportId(reportId: string): Promise<SubjectScaleNames> {
    const report = await prismaClient.classReport.findUniqueOrThrow({ where: { id: reportId }, select: { class_id: true, kind: true, month: true } });
    return SubjectScaleService.forReport(report.class_id, report.kind, report.month);
  }

  static async set(unitId: string, request: SetSubjectScaleRequest, principal: AuthPrincipal): Promise<SubjectScaleResponse> {
    await ReviewChainService.unitInScope(unitId, principal);
    const before = (await SubjectScaleService.ofUnit(unitId))[request.scale];
    if (request.levels.length < before.length) await SubjectScaleService.assertUnused(unitId, request.scale, request.levels.length);
    const data = { levels: request.levels, updated_by_id: principal.user.id };
    await prismaClient.subjectScaleSet.upsert({ where: { unit_id_scale: { unit_id: unitId, scale: request.scale } }, create: { unit_id: unitId, scale: request.scale, ...data }, update: data });
    return { scale: request.scale, levels: request.levels };
  }

  // Fewer levels: no level taken away may still be given at an objective of a narrative being written, in a subject on that scale. An approved one keeps its names.
  private static async assertUnused(unitId: string, scale: ReportScale, count: number) {
    const narratives = await prismaClient.classNarrative.findMany({
      where: { kind: ClassReportKind.MONTHLY, subject_scales: { equals: Prisma.DbNull }, class: { grade: { unit_id: unitId } } },
      select: { class_id: true, month: true, class: { select: { name: true } }, subjects: { select: { subject_id: true, objective_levels: true } } },
      orderBy: { id: "asc" },
    });
    const used: string[] = [];
    for (const narrative of narratives) {
      const levels = narrative.subjects.filter((row) => Object.values(row.objective_levels as Record<string, Record<string, number>>).some((byStudent) => Object.values(byStudent).some((level) => level > count)));
      if (levels.length === 0) continue;
      const sections = await prismaClient.classReportSubject.findMany({ where: { report: { class_id: narrative.class_id, kind: ClassReportKind.MONTHLY, month: narrative.month }, subject_id: { in: levels.map((row) => row.subject_id) }, scale }, select: { id: true } });
      if (sections.length > 0) used.push(narrative.class.name);
    }
    if (used.length === 0) return;
    const others = used.length - 1;
    const more = others > 0 ? ` ${ClassNarrativeErrorMessage.SCALE_LEVEL_IN_USE_MORE} ${others} ${ClassNarrativeErrorMessage.SCALE_LEVEL_IN_USE_OTHERS}` : "";
    throw new ResponseError(409, `${ClassNarrativeErrorMessage.SUBJECT_LEVEL_IN_USE} ${used[0]}${more}. ${ClassNarrativeErrorMessage.MOVE_OBJECTIVES}`);
  }
}
