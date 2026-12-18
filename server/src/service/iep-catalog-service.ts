import { IepProgramErrorMessage } from "../constants/iep-program";
import { LIMITS } from "../constants/limits";
import { ResponseError } from "../error/response-error";
import { IepCatalogKind, Prisma } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import type { IepCatalogItemResponse } from "../model/iep-program-model";
import { serializable } from "../utils/iep-transaction";
import { IepErrorMessage } from "../constants/iep";

type Row = { id: string; kind: IepCatalogKind; label: string; position: number; is_active: boolean; version: number; central_id?: string | null };

const toResponse = (row: Row): IepCatalogItemResponse => ({ id: row.id, kind: row.kind, label: row.label, position: row.position, is_active: row.is_active, version: row.version, from_central: row.central_id != null });
const keyOf = (label: string) => label.trim().toLowerCase();

// The lists the IEP of a semester chooses from (placements, subjects, areas, accommodations, methods). The coordinator keeps them.
export class IepCatalogService {
  static async list(query: { kind?: IepCatalogKind; include_inactive?: "true" | "false" }): Promise<{ items: IepCatalogItemResponse[] }> {
    // The subjects are those of Central, listed by name and always on.
    const subjects = query.kind === undefined || query.kind === IepCatalogKind.SUBJECT ? await prismaClient.subject.findMany({ where: { own: false }, orderBy: { name: "asc" }, select: { id: true, name: true }, take: LIMITS.IEP_CATALOG_ITEMS_MAX }) : [];
    const fromCentral = subjects.map((row, index) => ({ id: row.id, kind: IepCatalogKind.SUBJECT, label: row.name, position: index + 1, is_active: true, version: 1, central_id: row.id }));
    const rows = await prismaClient.iepCatalogItem.findMany({
      where: { ...(query.kind ? { kind: query.kind } : { kind: { not: IepCatalogKind.SUBJECT } }), ...(query.include_inactive === "true" ? {} : { is_active: true }) },
      orderBy: [{ kind: "asc" }, { position: "asc" }, { label: "asc" }],
      take: LIMITS.IEP_CATALOG_ITEMS_MAX * Object.keys(IepCatalogKind).length,
    });
    return { items: [...rows.map(toResponse), ...fromCentral.map(toResponse)].sort((a, b) => a.kind.localeCompare(b.kind) || a.position - b.position) };
  }

  static async create(request: { kind: IepCatalogKind; label: string }, principal: AuthPrincipal): Promise<IepCatalogItemResponse> {
    if (request.kind === IepCatalogKind.SUBJECT) throw new ResponseError(400, IepProgramErrorMessage.SUBJECTS_FROM_CENTRAL);
    const row = await serializable(async (tx) => {
      // A list Central keeps is not added to here.
      if ((await tx.iepCatalogItem.count({ where: { kind: request.kind, central_id: { not: null } } })) > 0) throw new ResponseError(409, IepProgramErrorMessage.KEPT_IN_CENTRAL);
      const count = await tx.iepCatalogItem.count({ where: { kind: request.kind } });
      if (count >= LIMITS.IEP_CATALOG_ITEMS_MAX) throw new ResponseError(409, IepProgramErrorMessage.CATALOG_EXISTS);
      const last = await tx.iepCatalogItem.findFirst({ where: { kind: request.kind }, orderBy: { position: "desc" }, select: { position: true } });
      try {
        return await tx.iepCatalogItem.create({ data: { kind: request.kind, label: request.label, label_key: keyOf(request.label), position: (last?.position ?? 0) + 1, created_by_id: principal.user.id } });
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw new ResponseError(409, IepProgramErrorMessage.CATALOG_EXISTS);
        throw error;
      }
    });
    return toResponse(row);
  }

  static async update(id: string, request: { label: string; expected_version: number }): Promise<IepCatalogItemResponse> {
    return IepCatalogService.change(id, request.expected_version, { label: request.label, label_key: keyOf(request.label) });
  }

  static async setActive(id: string, request: { is_active: boolean; expected_version: number }): Promise<IepCatalogItemResponse> {
    return IepCatalogService.change(id, request.expected_version, { is_active: request.is_active });
  }

  private static async change(id: string, expectedVersion: number, data: Prisma.IepCatalogItemUpdateInput): Promise<IepCatalogItemResponse> {
    const row = await serializable(async (tx) => {
      const found = await tx.iepCatalogItem.findUnique({ where: { id }, select: { id: true, version: true, central_id: true } });
      if (!found) throw new ResponseError(404, IepProgramErrorMessage.CATALOG_NOT_FOUND);
      if (found.central_id !== null) throw new ResponseError(409, IepProgramErrorMessage.KEPT_IN_CENTRAL);
      if (found.version !== expectedVersion) throw new ResponseError(409, IepErrorMessage.VERSION_CONFLICT);
      try {
        return await tx.iepCatalogItem.update({ where: { id }, data: { ...data, version: { increment: 1 } } });
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw new ResponseError(409, IepProgramErrorMessage.CATALOG_EXISTS);
        throw error;
      }
    });
    return toResponse(row);
  }
}
