import { FEDC_MAX_POINTS_PER_ITEM, FEDC_RATING_POINTS, ObservationErrorMessage } from "../constants/observation";
import { ResponseError } from "../error/response-error";
import type { FedcRating } from "../generated/prisma/client";
import type { FedcDefinitionBody } from "../validation/observation-validation";

export type FedcAnswer = { item_id: string; rating: FedcRating };
export type FedcScored = {
  responses: Record<string, { rating: FedcRating; score: number }>;
  milestone_scores: Record<string, number>;
  total_score: number;
  max_score: number;
};

// Pure: the points of the answers against the questions of one instrument version.
// A draft may be partial; completing needs every question answered.
export function scoreFedc(definition: FedcDefinitionBody, answers: readonly FedcAnswer[], requireComplete: boolean): FedcScored {
  const milestoneOf = new Map<string, number>();
  for (const milestone of definition.milestones) {
    for (const item of milestone.items) milestoneOf.set(item.id, milestone.id);
  }

  const responses: FedcScored["responses"] = {};
  const milestoneScores: Record<string, number> = Object.fromEntries(definition.milestones.map((milestone) => [String(milestone.id), 0]));
  let total = 0;
  for (const answer of answers) {
    const milestoneId = milestoneOf.get(answer.item_id);
    if (milestoneId === undefined) throw new ResponseError(400, ObservationErrorMessage.UNKNOWN_ITEM);
    if (responses[answer.item_id]) throw new ResponseError(400, ObservationErrorMessage.DUPLICATE_ANSWER);
    const score = FEDC_RATING_POINTS[answer.rating];
    responses[answer.item_id] = { rating: answer.rating, score };
    milestoneScores[String(milestoneId)]! += score;
    total += score;
  }

  if (requireComplete && Object.keys(responses).length !== milestoneOf.size) {
    throw new ResponseError(400, ObservationErrorMessage.INCOMPLETE);
  }

  return { responses, milestone_scores: milestoneScores, total_score: total, max_score: milestoneOf.size * FEDC_MAX_POINTS_PER_ITEM };
}
