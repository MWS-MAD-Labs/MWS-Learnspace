import { ObservationErrorMessage } from "../constants/observation";
import { ResponseError } from "../error/response-error";
import { Permission } from "../permissions";
import { Prisma } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import { toDefinitionResponse, type DefinitionResponse } from "../model/observation-model";
import type { DefinitionChangeRequest, DefinitionRequest } from "../validation/observation-validation";

const UNIQUE_VIOLATION = "P2002";

async function findOrFail(id: string) {
  const row = await prismaClient.observationDefinition.findUnique({ where: { id } });
  if (!row) throw new ResponseError(404, ObservationErrorMessage.DEFINITION_NOT_FOUND);
  return row;
}

// Instruments such as FEDC. Managers write them; everyone else reads published versions.
export class ObservationDefinitionService {
  // Managers see every version, others the newest published version of each key.
  static async list(principal: AuthPrincipal): Promise<DefinitionResponse[]> {
    const rows = await prismaClient.observationDefinition.findMany({
      where: principal.user.permissions.includes(Permission.OBSERVATION_MANAGE) ? {} : { published_at: { not: null } },
      orderBy: [{ key: "asc" }, { version: "desc" }],
    });
    if (principal.user.permissions.includes(Permission.OBSERVATION_MANAGE)) return rows.map(toDefinitionResponse);
    const seen = new Set<string>();
    return rows.filter((row) => (seen.has(row.key) ? false : (seen.add(row.key), true))).map(toDefinitionResponse);
  }

  // A new version of a key, open for changes until it is published.
  static async create(request: DefinitionRequest, principal: AuthPrincipal): Promise<DefinitionResponse> {
    for (let attempt = 0; ; attempt += 1) {
      try {
        const latest = await prismaClient.observationDefinition.findFirst({ where: { key: request.key }, orderBy: { version: "desc" } });
        if (latest && latest.type !== request.type) throw new ResponseError(409, ObservationErrorMessage.DEFINITION_TYPE_MISMATCH);
        const row = await prismaClient.observationDefinition.create({
          data: { key: request.key, type: request.type, title: request.title, body: request.body, version: (latest?.version ?? 0) + 1, created_by_id: principal.user.id },
        });
        return toDefinitionResponse(row);
      } catch (error) {
        // Two managers took the same version number: the second tries once more with the next one.
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === UNIQUE_VIOLATION && attempt === 0) continue;
        throw error;
      }
    }
  }

  static async update(id: string, request: DefinitionChangeRequest): Promise<DefinitionResponse> {
    await ObservationDefinitionService.assertDraft(id);
    // Guarded again in the write, so a publish between the check and the write wins.
    const result = await prismaClient.observationDefinition.updateMany({ where: { id, published_at: null }, data: { title: request.title, body: request.body } });
    if (result.count === 0) throw new ResponseError(409, ObservationErrorMessage.DEFINITION_PUBLISHED);
    return toDefinitionResponse(await findOrFail(id));
  }

  static async publish(id: string): Promise<DefinitionResponse> {
    await ObservationDefinitionService.assertDraft(id);
    const result = await prismaClient.observationDefinition.updateMany({ where: { id, published_at: null }, data: { published_at: new Date() } });
    if (result.count === 0) throw new ResponseError(409, ObservationErrorMessage.DEFINITION_PUBLISHED);
    return toDefinitionResponse(await findOrFail(id));
  }

  private static async assertDraft(id: string) {
    const row = await findOrFail(id);
    if (row.published_at) throw new ResponseError(409, ObservationErrorMessage.DEFINITION_PUBLISHED);
  }
}
