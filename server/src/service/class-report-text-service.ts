import { ClassReportErrorMessage } from "../constants/class-report";
import { ResponseError } from "../error/response-error";
import { Prisma } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import { serializable } from "../utils/iep-transaction";
import type { SaveLevelTextRequest } from "../validation/class-report-validation";

export type ClassReportTextResponse = { level: number; text: string; version: number };

const toResponse = (row: ClassReportTextResponse): ClassReportTextResponse => ({ level: row.level, text: row.text, version: row.version });

// The words each teacher keeps for the levels of the class report, one text for each level, to put into what is written of a student and then change.
// A teacher sees and changes only their own. What goes into a report is a copy, so a change here never changes a report.
export class ClassReportTextService {
  static async list(principal: AuthPrincipal): Promise<{ items: ClassReportTextResponse[] }> {
    const rows = await prismaClient.classReportText.findMany({ where: { owner_id: principal.user.id }, orderBy: { level: "asc" }, take: 3 });
    return { items: rows.map(toResponse) };
  }

  // Writes the text of a level the first time, and changes it after with the version that was read.
  static async save(level: number, request: SaveLevelTextRequest, principal: AuthPrincipal): Promise<ClassReportTextResponse> {
    const owner_id = principal.user.id;
    const row = await serializable(async (tx) => {
      const found = await tx.classReportText.findUnique({ where: { owner_id_level: { owner_id, level } }, select: { id: true, version: true } });
      if (!found) {
        if (request.expected_version !== undefined) throw new ResponseError(409, ClassReportErrorMessage.VERSION_CONFLICT);
        try {
          return await tx.classReportText.create({ data: { owner_id, level, text: request.text } });
        } catch (error) {
          if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw new ResponseError(409, ClassReportErrorMessage.VERSION_CONFLICT);
          throw error;
        }
      }
      if (found.version !== request.expected_version) throw new ResponseError(409, ClassReportErrorMessage.VERSION_CONFLICT);
      return tx.classReportText.update({ where: { id: found.id }, data: { text: request.text, version: { increment: 1 } } });
    });
    return toResponse(row);
  }

  static async clear(level: number, principal: AuthPrincipal): Promise<void> {
    const removed = await prismaClient.classReportText.deleteMany({ where: { owner_id: principal.user.id, level } });
    if (removed.count === 0) throw new ResponseError(404, ClassReportErrorMessage.TEXT_NOT_FOUND);
  }
}
