import { ClassNarrativeErrorMessage, DEFAULT_SCALE } from "../constants/class-narrative";
import { ResponseError } from "../error/response-error";
import { ClassReportKind, Prisma } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import type { ReportScaleResponse } from "../model/class-report-model";
import type { SetReportScaleRequest } from "../validation/class-narrative-validation";
import { ReviewChainService } from "./review-chain-service";

export const REPORT_KINDS = [ClassReportKind.MONTHLY, ClassReportKind.MID_SEMESTER, ClassReportKind.SEMESTER] as const;

type ScaleRow = { kind: ClassReportKind; levels: unknown };

// The names of the levels a unit marks its students at in the narrative of each kind of report; the default three where it has not named its own.
export class ReportScaleService {
  static read(rows: ScaleRow[] | undefined, kind: ClassReportKind): string[] {
    const own = rows?.find((row) => row.kind === kind)?.levels;
    return Array.isArray(own) && own.every((name) => typeof name === "string") ? (own as string[]) : [...DEFAULT_SCALE];
  }

  static all(rows: ScaleRow[] | undefined): ReportScaleResponse[] {
    return REPORT_KINDS.map((kind) => ({ kind, levels: ReportScaleService.read(rows, kind) }));
  }

  static async of(unitId: string | null, kind: ClassReportKind): Promise<string[]> {
    if (!unitId) return [...DEFAULT_SCALE];
    return ReportScaleService.read(await prismaClient.reportScaleSet.findMany({ where: { unit_id: unitId, kind }, select: { kind: true, levels: true } }), kind);
  }

  static async forClass(classId: string, kind: ClassReportKind): Promise<string[]> {
    const klass = await prismaClient.class.findUniqueOrThrow({ where: { id: classId }, select: { grade: { select: { unit_id: true } } } });
    return ReportScaleService.of(klass.grade.unit_id, kind);
  }

  static async set(unitId: string, request: SetReportScaleRequest, principal: AuthPrincipal): Promise<ReportScaleResponse> {
    await ReviewChainService.unitInScope(unitId, principal);
    // Fewer levels: none taken away may still hold students in a narrative being written. An approved one keeps its own names.
    const open = { kind: request.kind, scale: { equals: Prisma.DbNull }, class: { grade: { unit_id: unitId } } };
    const used = await prismaClient.classNarrativeGroup.findMany({ where: { level: { gt: request.levels.length }, narrative: open }, select: { narrative_id: true, narrative: { select: { class: { select: { name: true } } } } }, distinct: ["narrative_id"], orderBy: { narrative_id: "asc" } });
    if (used.length > 0) {
      const others = used.length - 1;
      const more = others > 0 ? ` ${ClassNarrativeErrorMessage.SCALE_LEVEL_IN_USE_MORE} ${others} ${ClassNarrativeErrorMessage.SCALE_LEVEL_IN_USE_OTHERS}` : "";
      throw new ResponseError(409, `${ClassNarrativeErrorMessage.SCALE_LEVEL_IN_USE} ${used[0]!.narrative.class.name}${more}. ${ClassNarrativeErrorMessage.MOVE_STUDENTS}`);
    }
    const data = { levels: request.levels, updated_by_id: principal.user.id };
    await prismaClient.reportScaleSet.upsert({ where: { unit_id_kind: { unit_id: unitId, kind: request.kind } }, create: { unit_id: unitId, kind: request.kind, ...data }, update: data });
    return { kind: request.kind, levels: request.levels };
  }
}
