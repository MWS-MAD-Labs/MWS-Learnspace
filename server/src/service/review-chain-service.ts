import { ResponseError } from "../error/response-error";
import { AuthErrorMessage } from "../constants/auth";
import { DEFAULT_REVIEW_CHAIN, REVIEW_STAGE_PERMISSION } from "../constants/class-narrative";
import { ReviewStage } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import type { ReviewChainResponse } from "../model/class-narrative-model";
import { Permission } from "../permissions";
import type { SetReviewChainRequest } from "../validation/class-narrative-validation";
import { UnitScopeService } from "./unit-scope-service";

// The stages a narrative goes through with the editor, per unit: SD may have three reviewers one after the other and TK two.
export class ReviewChainService {
  // The chain of the unit of a class, or the coordinator only.
  static async forClass(classId: string): Promise<readonly ReviewStage[]> {
    const klass = await prismaClient.class.findUniqueOrThrow({ where: { id: classId }, select: { grade: { select: { unit: { select: { review_chain: { select: { stages: true } } } } } } } });
    return ReviewChainService.read(klass.grade.unit?.review_chain?.stages);
  }

  static read(stages: readonly ReviewStage[] | undefined): readonly ReviewStage[] {
    return stages && stages.length > 0 ? stages : DEFAULT_REVIEW_CHAIN;
  }

  // The stage that holds the narrative, kept inside the chain if the unit shortened it meanwhile.
  static current(chain: readonly ReviewStage[], index: number): ReviewStage {
    return chain[Math.min(index, chain.length - 1)]!;
  }

  static may(principal: AuthPrincipal, stage: ReviewStage) {
    return principal.user.permissions.includes(REVIEW_STAGE_PERMISSION[stage]);
  }

  static async forUnit(unitId: string): Promise<ReviewChainResponse> {
    const row = await prismaClient.unitReviewChain.findUnique({ where: { unit_id: unitId }, select: { stages: true } });
    return { unit_id: unitId, stages: [...ReviewChainService.read(row?.stages)] };
  }

  static async set(unitId: string, request: SetReviewChainRequest, principal: AuthPrincipal): Promise<ReviewChainResponse> {
    if (!principal.user.permissions.includes(Permission.REPORT_MANAGE)) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
    if (!UnitScopeService.includesUnit(await UnitScopeService.of(principal), unitId)) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
    if ((await prismaClient.unit.count({ where: { id: unitId } })) === 0) throw new ResponseError(404, "Unit not found");
    await prismaClient.unitReviewChain.upsert({ where: { unit_id: unitId }, create: { unit_id: unitId, stages: request.stages, updated_by_id: principal.user.id }, update: { stages: request.stages, updated_by_id: principal.user.id } });
    return ReviewChainService.forUnit(unitId);
  }
}
