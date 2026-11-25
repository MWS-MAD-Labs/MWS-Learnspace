import { IepErrorMessage, IepNarrativeMessage } from "../constants/iep";
import { LIMITS } from "../constants/limits";
import { ResponseError } from "../error/response-error";
import { Prisma } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import { serializable } from "../utils/iep-transaction";
import type { IepNarrativeActiveRequest, IepNarrativeCreateRequest, IepNarrativeUpdateRequest } from "../validation/iep-narrative-validation";

export type IepNarrativeTemplateResponse = { id: string; score: number; title: string; text: string; position: number; is_active: boolean; version: number };

type Row = IepNarrativeTemplateResponse & { title_key: string };

const toResponse = (row: Row): IepNarrativeTemplateResponse => ({ id: row.id, score: row.score, title: row.title, text: row.text, position: row.position, is_active: row.is_active, version: row.version });
const keyOf = (title: string) => title.trim().toLowerCase();

// The words the coordinator keeps for each score, for every SE teacher to put into the narrative of a month or a semester of any student and then
// change for that student. What goes into a report is a copy of the words, so a change here never changes a report.
export class IepNarrativeTemplateService {
  static async list(query: { score?: number; include_inactive?: "true" | "false" }): Promise<{ items: IepNarrativeTemplateResponse[] }> {
    const rows = await prismaClient.iepNarrativeTemplate.findMany({
      where: { ...(query.score ? { score: query.score } : {}), ...(query.include_inactive === "true" ? {} : { is_active: true }) },
      orderBy: [{ score: "asc" }, { position: "asc" }, { title: "asc" }],
      take: LIMITS.IEP_NARRATIVE_TEMPLATES_MAX * 5,
    });
    return { items: rows.map(toResponse) };
  }

  static async create(request: IepNarrativeCreateRequest, principal: AuthPrincipal): Promise<IepNarrativeTemplateResponse> {
    const row = await serializable(async (tx) => {
      if ((await tx.iepNarrativeTemplate.count({ where: { score: request.score } })) >= LIMITS.IEP_NARRATIVE_TEMPLATES_MAX) throw new ResponseError(409, IepNarrativeMessage.FULL);
      const last = await tx.iepNarrativeTemplate.findFirst({ where: { score: request.score }, orderBy: { position: "desc" }, select: { position: true } });
      try {
        return await tx.iepNarrativeTemplate.create({ data: { score: request.score, title: request.title, title_key: keyOf(request.title), text: request.text, position: (last?.position ?? 0) + 1, created_by_id: principal.user.id } });
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw new ResponseError(409, IepNarrativeMessage.EXISTS);
        throw error;
      }
    });
    return toResponse(row);
  }

  static async update(id: string, request: IepNarrativeUpdateRequest): Promise<IepNarrativeTemplateResponse> {
    return IepNarrativeTemplateService.change(id, request.expected_version, { title: request.title, title_key: keyOf(request.title), text: request.text });
  }

  static async setActive(id: string, request: IepNarrativeActiveRequest): Promise<IepNarrativeTemplateResponse> {
    return IepNarrativeTemplateService.change(id, request.expected_version, { is_active: request.is_active });
  }

  private static async change(id: string, expectedVersion: number, data: Prisma.IepNarrativeTemplateUpdateInput): Promise<IepNarrativeTemplateResponse> {
    const row = await serializable(async (tx) => {
      const found = await tx.iepNarrativeTemplate.findUnique({ where: { id }, select: { id: true, version: true } });
      if (!found) throw new ResponseError(404, IepNarrativeMessage.NOT_FOUND);
      if (found.version !== expectedVersion) throw new ResponseError(409, IepErrorMessage.VERSION_CONFLICT);
      try {
        return await tx.iepNarrativeTemplate.update({ where: { id }, data: { ...data, version: { increment: 1 } } });
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw new ResponseError(409, IepNarrativeMessage.EXISTS);
        throw error;
      }
    });
    return toResponse(row);
  }
}
