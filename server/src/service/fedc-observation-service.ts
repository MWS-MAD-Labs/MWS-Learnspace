import { ObservationErrorMessage } from "../constants/observation";
import { ResponseError } from "../error/response-error";
import { ObservationAction, ObservationStatus, Prisma } from "../generated/prisma/client";
import type { AuthPrincipal } from "../model/auth-model";
import { toFedcResponse, type FedcObservationResponse } from "../model/observation-model";
import { parseIsoDate } from "../utils/date";
import type { AnswersRequest, FedcDefinitionBody } from "../validation/observation-validation";
import { scoreFedc } from "./fedc-scoring";
import { logChange, serializable } from "./observation-assignment-service";

const OPEN: ObservationStatus[] = [ObservationStatus.PENDING, ObservationStatus.IN_PROGRESS];
const UNIQUE_VIOLATION = "P2002";

// Saves the answers of an FEDC assignment, as a draft or as the final answer.
// Only the teacher it was assigned to; the server works out every score.
export class FedcObservationService {
  static saveDraft(assignmentId: string, request: AnswersRequest, principal: AuthPrincipal) {
    return FedcObservationService.save(assignmentId, request, principal, false);
  }

  static complete(assignmentId: string, request: AnswersRequest, principal: AuthPrincipal) {
    return FedcObservationService.save(assignmentId, request, principal, true);
  }

  private static async save(assignmentId: string, request: AnswersRequest, principal: AuthPrincipal, final: boolean): Promise<FedcObservationResponse> {
    try {
      return await serializable(async (tx) => {
        const assignment = await tx.observationAssignment.findUnique({ where: { id: assignmentId }, include: { definition: true, fedc: true } });
        if (!assignment) throw new ResponseError(404, ObservationErrorMessage.ASSIGNMENT_NOT_FOUND);
        if (assignment.assigned_to_person_id !== principal.claims.sub) throw new ResponseError(403, ObservationErrorMessage.NOT_YOURS);
        if (!OPEN.includes(assignment.status)) throw new ResponseError(409, ObservationErrorMessage.NOT_OPEN);
        if (!assignment.definition.published_at) throw new ResponseError(409, ObservationErrorMessage.DEFINITION_NOT_PUBLISHED);

        const scored = scoreFedc(assignment.definition.body as FedcDefinitionBody, request.responses, final);
        if (request.expected_version !== (assignment.fedc?.version ?? 0)) throw new ResponseError(409, ObservationErrorMessage.VERSION_CONFLICT);

        const now = new Date();
        const data = {
          observation_date: parseIsoDate(request.observation_date),
          responses: scored.responses,
          milestone_scores: scored.milestone_scores,
          total_score: scored.total_score,
          max_score: scored.max_score,
          notes: request.notes,
          ...(final ? { completed_at: now } : {}),
        };
        const saved = assignment.fedc
          ? await tx.fedcObservation.update({ where: { id: assignment.fedc.id }, data: { ...data, version: { increment: 1 } } })
          : await tx.fedcObservation.create({ data: { ...data, assignment_id: assignment.id, observer_id: principal.user.id } });

        const moved = await tx.observationAssignment.updateMany({
          where: { id: assignment.id, status: { in: OPEN } },
          data: final ? { status: ObservationStatus.COMPLETED, completed_at: now } : { status: ObservationStatus.IN_PROGRESS },
        });
        if (moved.count === 0) throw new ResponseError(409, ObservationErrorMessage.NOT_OPEN);
        await logChange(tx, assignment.id, final ? ObservationAction.COMPLETED : ObservationAction.DRAFT_SAVED, principal);
        return toFedcResponse(saved);
      });
    } catch (error) {
      // The assignment already has an answer row: another save came first.
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === UNIQUE_VIOLATION) {
        throw new ResponseError(409, ObservationErrorMessage.VERSION_CONFLICT);
      }
      throw error;
    }
  }
}
