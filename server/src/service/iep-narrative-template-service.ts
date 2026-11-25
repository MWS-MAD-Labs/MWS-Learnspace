import { IepErrorMessage, IepNarrativeMessage } from "../constants/iep";
import { ResponseError } from "../error/response-error";
import { Prisma } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import { serializable } from "../utils/iep-transaction";
import type { IepNarrativeSaveRequest } from "../validation/iep-narrative-validation";

export type IepNarrativeTemplateResponse = { score: number; text: string; version: number };

const toResponse = (row: IepNarrativeTemplateResponse): IepNarrativeTemplateResponse => ({ score: row.score, text: row.text, version: row.version });

// The words each SE teacher keeps for the scores, one text for each score, for use in the narrative of a month or a semester and then changed for
// the student. A teacher sees and changes only their own. What goes into a report is a copy of the words, so a change here never changes a report.
export class IepNarrativeTemplateService {
  static async list(principal: AuthPrincipal): Promise<{ items: IepNarrativeTemplateResponse[] }> {
    const rows = await prismaClient.iepNarrativeTemplate.findMany({ where: { owner_id: principal.user.id }, orderBy: { score: "asc" }, take: 5 });
    return { items: rows.map(toResponse) };
  }

  // Writes the text of a score the first time, and changes it after with the version that was read.
  static async save(score: number, request: IepNarrativeSaveRequest, principal: AuthPrincipal): Promise<IepNarrativeTemplateResponse> {
    const owner_id = principal.user.id;
    const row = await serializable(async (tx) => {
      const found = await tx.iepNarrativeTemplate.findUnique({ where: { owner_id_score: { owner_id, score } }, select: { id: true, version: true } });
      if (!found) {
        if (request.expected_version !== undefined) throw new ResponseError(409, IepErrorMessage.VERSION_CONFLICT);
        try {
          return await tx.iepNarrativeTemplate.create({ data: { owner_id, score, text: request.text } });
        } catch (error) {
          if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw new ResponseError(409, IepErrorMessage.VERSION_CONFLICT);
          throw error;
        }
      }
      if (found.version !== request.expected_version) throw new ResponseError(409, IepErrorMessage.VERSION_CONFLICT);
      return tx.iepNarrativeTemplate.update({ where: { id: found.id }, data: { text: request.text, version: { increment: 1 } } });
    });
    return toResponse(row);
  }

  // Empties the score: the text is removed.
  static async clear(score: number, principal: AuthPrincipal): Promise<void> {
    const removed = await prismaClient.iepNarrativeTemplate.deleteMany({ where: { owner_id: principal.user.id, score } });
    if (removed.count === 0) throw new ResponseError(404, IepNarrativeMessage.NOT_FOUND);
  }
}
