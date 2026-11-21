import { MtssActiveFilter, MtssErrorMessage } from "../constants/mtss";
import { AuthErrorMessage } from "../constants/auth";
import { ResponseError } from "../error/response-error";
import { MtssAction, type Prisma } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import { pagingOf, type MtssPaging, type MtssStrategyResponse } from "../model/mtss-model";
import { serializable } from "../utils/iep-transaction";
import type { MtssStrategyActiveRequest, MtssStrategyQuery, MtssStrategyRequest, MtssStrategyUpdateRequest } from "../validation/mtss-validation";
import { MtssAccessService } from "./mtss-access-service";

const include = {
  focus_areas: { select: { focus_area: { select: { id: true, name: true } } } },
  created_by: { select: { central_person_id: true, full_name: true, email: true } },
} satisfies Prisma.MtssStrategyInclude;
type Row = Prisma.MtssStrategyGetPayload<{ include: typeof include }>;

const toResponse = (row: Row): MtssStrategyResponse => ({
  id: row.id,
  name: row.name,
  overview: row.overview,
  how_it_works: row.how_it_works,
  tiers: row.tiers,
  focus_areas: row.focus_areas.map((link) => link.focus_area).sort((a, b) => a.name.localeCompare(b.name)),
  best_for: row.best_for,
  steps: row.steps,
  materials: row.materials,
  duration_minutes: row.duration_minutes,
  group_friendly: row.group_friendly,
  tags: row.tags,
  is_active: row.is_active,
  version: row.version,
  created_by: row.created_by ? { person_id: row.created_by.central_person_id, name: row.created_by.full_name ?? row.created_by.email } : null,
  created_at: row.created_at.toISOString(),
  updated_at: row.updated_at.toISOString(),
});

const data = (request: Omit<MtssStrategyRequest, "focus_area_ids">) => ({
  name: request.name,
  name_key: request.name.toLowerCase(),
  overview: request.overview,
  how_it_works: request.how_it_works,
  tiers: request.tiers,
  best_for: request.best_for,
  steps: request.steps,
  materials: request.materials,
  duration_minutes: request.duration_minutes,
  group_friendly: request.group_friendly,
  tags: request.tags,
});

// Every focus area of a strategy has to exist.
async function assertFocusAreas(tx: Prisma.TransactionClient, ids: string[]) {
  if ((await tx.mtssFocusArea.count({ where: { id: { in: ids } } })) !== ids.length) throw new ResponseError(404, MtssErrorMessage.STRATEGY_FOCUS_AREA_NOT_FOUND);
}

// The library of strategies the intervention plans draw on. Strategies are retired, never deleted.
export class MtssStrategyService {
  static async list(query: MtssStrategyQuery, principal: AuthPrincipal): Promise<{ items: MtssStrategyResponse[]; paging: MtssPaging }> {
    if (query.is_active !== MtssActiveFilter.TRUE && !MtssAccessService.isManager(principal)) {
      throw new ResponseError(403, MtssErrorMessage.MANAGER_ONLY_FILTER);
    }
    const search = query.search?.toLowerCase();
    const where: Prisma.MtssStrategyWhereInput = {
      ...(query.is_active === MtssActiveFilter.ALL ? {} : { is_active: query.is_active === MtssActiveFilter.TRUE }),
      ...(query.tier ? { tiers: { has: query.tier } } : {}),
      ...(query.focus_area_id ? { focus_areas: { some: { focus_area: { OR: [{ id: query.focus_area_id }, ...(query.include_universal ? [{ is_universal: true }] : [])] } } } } : {}),
      ...(search ? { OR: [{ name_key: { contains: search } }, { tags: { has: search } }] } : {}),
    };
    const [total, rows] = await Promise.all([
      prismaClient.mtssStrategy.count({ where }),
      prismaClient.mtssStrategy.findMany({ where, include, orderBy: { name_key: "asc" }, skip: (query.page - 1) * query.size, take: query.size }),
    ]);
    return { items: rows.map(toResponse), paging: pagingOf(query.page, query.size, total) };
  }

  static async get(id: string): Promise<MtssStrategyResponse> {
    const row = await prismaClient.mtssStrategy.findUnique({ where: { id }, include });
    if (!row) throw new ResponseError(404, MtssErrorMessage.STRATEGY_NOT_FOUND);
    return toResponse(row);
  }

  static async create(request: MtssStrategyRequest, principal: AuthPrincipal): Promise<MtssStrategyResponse> {
    const id = await serializable(async (tx) => {
      const taken = await tx.mtssStrategy.count({ where: { name_key: request.name.toLowerCase() } });
      if (taken > 0) throw new ResponseError(409, MtssErrorMessage.STRATEGY_EXISTS);
      await assertFocusAreas(tx, request.focus_area_ids);
      const { focus_area_ids, ...fields } = request;
      const row = await tx.mtssStrategy.create({
        data: { ...data(fields), created_by_id: principal.user.id, focus_areas: { create: focus_area_ids.map((focus_area_id) => ({ focus_area_id })) } },
        select: { id: true },
      });
      await tx.mtssChange.create({ data: { strategy_id: row.id, action: MtssAction.STRATEGY_CREATED, changed_by_id: principal.user.id } });
      return row.id;
    });
    return MtssStrategyService.get(id);
  }

  static async update(id: string, request: MtssStrategyUpdateRequest, principal: AuthPrincipal): Promise<MtssStrategyResponse> {
    await serializable(async (tx) => {
      const current = await tx.mtssStrategy.findUnique({ where: { id }, select: { version: true } });
      if (!current) throw new ResponseError(404, MtssErrorMessage.STRATEGY_NOT_FOUND);
      if (current.version !== request.expected_version) throw new ResponseError(409, MtssErrorMessage.VERSION_CONFLICT);
      const other = await tx.mtssStrategy.count({ where: { name_key: request.name.toLowerCase(), id: { not: id } } });
      if (other > 0) throw new ResponseError(409, MtssErrorMessage.STRATEGY_EXISTS);
      await assertFocusAreas(tx, request.focus_area_ids);
      const { expected_version: _expected, focus_area_ids, ...fields } = request;
      await tx.mtssStrategyFocusArea.deleteMany({ where: { strategy_id: id } });
      await tx.mtssStrategyFocusArea.createMany({ data: focus_area_ids.map((focus_area_id) => ({ strategy_id: id, focus_area_id })) });
      await tx.mtssStrategy.update({ where: { id }, data: { ...data(fields), version: { increment: 1 } } });
      await tx.mtssChange.create({ data: { strategy_id: id, action: MtssAction.STRATEGY_EDITED, changed_by_id: principal.user.id } });
    });
    return MtssStrategyService.get(id);
  }

  static async setActive(id: string, request: MtssStrategyActiveRequest, principal: AuthPrincipal): Promise<MtssStrategyResponse> {
    if (!MtssAccessService.isManager(principal)) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
    await serializable(async (tx) => {
      const current = await tx.mtssStrategy.findUnique({ where: { id }, select: { version: true } });
      if (!current) throw new ResponseError(404, MtssErrorMessage.STRATEGY_NOT_FOUND);
      if (current.version !== request.expected_version) throw new ResponseError(409, MtssErrorMessage.VERSION_CONFLICT);
      await tx.mtssStrategy.update({ where: { id }, data: { is_active: request.is_active, version: { increment: 1 } } });
      await tx.mtssChange.create({ data: { strategy_id: id, action: MtssAction.STRATEGY_ACTIVE_CHANGED, changed_by_id: principal.user.id } });
    });
    return MtssStrategyService.get(id);
  }
}
