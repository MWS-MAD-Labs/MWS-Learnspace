import { MtssActiveFilter, MtssErrorMessage } from "../constants/mtss";
import { ResponseError } from "../error/response-error";
import { MtssAction, type Prisma } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import { pagingOf, type MtssGoalTemplateResponse, type MtssPaging } from "../model/mtss-model";
import { serializable } from "../utils/iep-transaction";
import type { MtssGoalTemplateActiveRequest, MtssGoalTemplateQuery, MtssGoalTemplateRequest, MtssGoalTemplateUpdateRequest } from "../validation/mtss-validation";
import { MtssAccessService } from "./mtss-access-service";

const include = {
  focus_area: { select: { id: true, name: true } },
  created_by: { select: { central_person_id: true, full_name: true, email: true } },
} satisfies Prisma.MtssGoalTemplateInclude;
type Row = Prisma.MtssGoalTemplateGetPayload<{ include: typeof include }>;

const toResponse = (row: Row): MtssGoalTemplateResponse => ({
  id: row.id,
  focus_area: row.focus_area,
  tiers: row.tiers,
  title: row.title,
  mode: row.mode,
  unit: row.unit,
  direction: row.direction,
  criteria: row.criteria,
  is_active: row.is_active,
  version: row.version,
  created_by: row.created_by ? { person_id: row.created_by.central_person_id, name: row.created_by.full_name ?? row.created_by.email } : null,
});

const data = (request: MtssGoalTemplateRequest) => ({
  focus_area_id: request.focus_area_id,
  tiers: request.tiers,
  title: request.title,
  title_key: request.title.toLowerCase(),
  mode: request.mode,
  unit: request.unit,
  direction: request.direction,
  criteria: request.criteria,
});

// The goals a teacher picks from, one per way of measuring progress. They are retired, never deleted, because interventions keep them.
export class MtssGoalTemplateService {
  static async list(query: MtssGoalTemplateQuery, principal: AuthPrincipal): Promise<{ items: MtssGoalTemplateResponse[]; paging: MtssPaging }> {
    if (query.is_active !== MtssActiveFilter.TRUE && !MtssAccessService.isManager(principal)) {
      throw new ResponseError(403, MtssErrorMessage.MANAGER_ONLY_FILTER);
    }
    const where: Prisma.MtssGoalTemplateWhereInput = {
      ...(query.is_active === MtssActiveFilter.ALL ? {} : { is_active: query.is_active === MtssActiveFilter.TRUE }),
      ...(query.focus_area_id ? { focus_area_id: query.focus_area_id } : {}),
      ...(query.tier ? { tiers: { has: query.tier } } : {}),
    };
    const [total, rows] = await Promise.all([
      prismaClient.mtssGoalTemplate.count({ where }),
      prismaClient.mtssGoalTemplate.findMany({
        where,
        include,
        orderBy: [{ focus_area: { name_key: "asc" } }, { title_key: "asc" }],
        skip: (query.page - 1) * query.size,
        take: query.size,
      }),
    ]);
    return { items: rows.map(toResponse), paging: pagingOf(query.page, query.size, total) };
  }

  static async get(id: string): Promise<MtssGoalTemplateResponse> {
    const row = await prismaClient.mtssGoalTemplate.findUnique({ where: { id }, include });
    if (!row) throw new ResponseError(404, MtssErrorMessage.GOAL_TEMPLATE_NOT_FOUND);
    return toResponse(row);
  }

  static async create(request: MtssGoalTemplateRequest, principal: AuthPrincipal): Promise<MtssGoalTemplateResponse> {
    const id = await serializable(async (tx) => {
      if ((await tx.mtssFocusArea.count({ where: { id: request.focus_area_id } })) === 0) throw new ResponseError(404, MtssErrorMessage.FOCUS_AREA_NOT_FOUND);
      const taken = await tx.mtssGoalTemplate.count({ where: { focus_area_id: request.focus_area_id, title_key: request.title.toLowerCase() } });
      if (taken > 0) throw new ResponseError(409, MtssErrorMessage.GOAL_TEMPLATE_EXISTS);
      const row = await tx.mtssGoalTemplate.create({ data: { ...data(request), created_by_id: principal.user.id }, select: { id: true } });
      await tx.mtssChange.create({ data: { goal_template_id: row.id, action: MtssAction.GOAL_TEMPLATE_CREATED, changed_by_id: principal.user.id } });
      return row.id;
    });
    return MtssGoalTemplateService.get(id);
  }

  static async update(id: string, request: MtssGoalTemplateUpdateRequest, principal: AuthPrincipal): Promise<MtssGoalTemplateResponse> {
    await serializable(async (tx) => {
      const current = await tx.mtssGoalTemplate.findUnique({ where: { id }, select: { version: true } });
      if (!current) throw new ResponseError(404, MtssErrorMessage.GOAL_TEMPLATE_NOT_FOUND);
      if (current.version !== request.expected_version) throw new ResponseError(409, MtssErrorMessage.VERSION_CONFLICT);
      if ((await tx.mtssFocusArea.count({ where: { id: request.focus_area_id } })) === 0) throw new ResponseError(404, MtssErrorMessage.FOCUS_AREA_NOT_FOUND);
      const other = await tx.mtssGoalTemplate.count({ where: { focus_area_id: request.focus_area_id, title_key: request.title.toLowerCase(), id: { not: id } } });
      if (other > 0) throw new ResponseError(409, MtssErrorMessage.GOAL_TEMPLATE_EXISTS);
      const { expected_version: _expected, ...fields } = request;
      await tx.mtssGoalTemplate.update({ where: { id }, data: { ...data(fields), version: { increment: 1 } } });
      await tx.mtssChange.create({ data: { goal_template_id: id, action: MtssAction.GOAL_TEMPLATE_EDITED, changed_by_id: principal.user.id } });
    });
    return MtssGoalTemplateService.get(id);
  }

  static async setActive(id: string, request: MtssGoalTemplateActiveRequest, principal: AuthPrincipal): Promise<MtssGoalTemplateResponse> {
    await serializable(async (tx) => {
      const current = await tx.mtssGoalTemplate.findUnique({ where: { id }, select: { version: true } });
      if (!current) throw new ResponseError(404, MtssErrorMessage.GOAL_TEMPLATE_NOT_FOUND);
      if (current.version !== request.expected_version) throw new ResponseError(409, MtssErrorMessage.VERSION_CONFLICT);
      await tx.mtssGoalTemplate.update({ where: { id }, data: { is_active: request.is_active, version: { increment: 1 } } });
      await tx.mtssChange.create({ data: { goal_template_id: id, action: MtssAction.GOAL_TEMPLATE_ACTIVE_CHANGED, changed_by_id: principal.user.id } });
    });
    return MtssGoalTemplateService.get(id);
  }
}
