import { ClassReportCommand } from "../constants/class-report";
import { ResponseError } from "../error/response-error";
import type { AuthPrincipal } from "../model/auth-model";
import type { NarrativeApproveResult } from "../model/class-narrative-model";
import type { ApproveNarrativesRequest } from "../validation/class-narrative-validation";
import { ClassNarrativeService } from "./class-narrative-service";

// Several narratives approved together from the tracker: each one is decided on its own, with every rule of a single approval, so one that cannot be
// approved yet does not hold the others back.
export class ClassNarrativeBatchService {
  static async approve(request: ApproveNarrativesRequest, principal: AuthPrincipal): Promise<NarrativeApproveResult[]> {
    const results: NarrativeApproveResult[] = [];
    // One at a time: each approval writes the reports of its class in its own transaction.
    for (const item of request.items) {
      const result = { class_id: item.class_id, kind: item.kind, key: item.key };
      try {
        await ClassNarrativeService.decide({ kind: item.kind, classId: item.class_id, key: item.key }, { command: ClassReportCommand.APPROVE, comment: "", expected_version: item.expected_version }, principal);
        results.push({ ...result, approved: true, error: null });
      } catch (error) {
        if (!(error instanceof ResponseError)) throw error;
        results.push({ ...result, approved: false, error: error.message });
      }
    }
    return results;
  }
}
