import { describe, expect, it } from "bun:test";
import { ObservationErrorMessage } from "../constants/observation";
import { FedcRating } from "../generated/prisma/client";
import { scoreFedc } from "../service/fedc-scoring";
import type { FedcDefinitionBody } from "../validation/observation-validation";

const definition: FedcDefinitionBody = {
  milestones: [
    { id: 1, title: "Regulation", items: [{ id: "a", number: "1.1", text: "A" }, { id: "b", number: "1.2", text: "B" }] },
    { id: 2, title: "Engaging", items: [{ id: "c", number: "2.1", text: "C" }] },
  ],
};

const fails = (run: () => unknown, message: string) => {
  try {
    run();
  } catch (error) {
    expect((error as Error).message).toBe(message);
    return;
  }
  throw new Error("Expected a failure");
};

describe("scoreFedc", () => {
  it.each([
    [FedcRating.ALWAYS, 3],
    [FedcRating.SOMETIMES, 2],
    [FedcRating.NEVER, 1],
    [FedcRating.WITH_ASSISTANCE, 0],
  ])("scores %s as %d points", (rating, points) => {
    expect(scoreFedc(definition, [{ item_id: "a", rating }], false).responses.a).toEqual({ rating, score: points });
  });

  it("adds points per milestone and in total, against a maximum of three per item", () => {
    const scored = scoreFedc(
      definition,
      [{ item_id: "a", rating: FedcRating.ALWAYS }, { item_id: "b", rating: FedcRating.SOMETIMES }, { item_id: "c", rating: FedcRating.NEVER }],
      true,
    );
    expect(scored.milestone_scores).toEqual({ "1": 5, "2": 1 });
    expect([scored.total_score, scored.max_score]).toEqual([6, 9]);
  });

  it("accepts a partial draft and keeps empty milestones at zero", () => {
    const scored = scoreFedc(definition, [{ item_id: "c", rating: FedcRating.ALWAYS }], false);
    expect(scored.milestone_scores).toEqual({ "1": 0, "2": 3 });
    expect(scored.max_score).toBe(9);
  });

  it("refuses to complete with a question left out", () => {
    fails(() => scoreFedc(definition, [{ item_id: "a", rating: FedcRating.ALWAYS }], true), ObservationErrorMessage.INCOMPLETE);
  });

  it("refuses a question that is not in the instrument", () => {
    fails(() => scoreFedc(definition, [{ item_id: "zzz", rating: FedcRating.ALWAYS }], false), ObservationErrorMessage.UNKNOWN_ITEM);
  });

  it("refuses the same question twice", () => {
    fails(
      () => scoreFedc(definition, [{ item_id: "a", rating: FedcRating.ALWAYS }, { item_id: "a", rating: FedcRating.NEVER }], false),
      ObservationErrorMessage.DUPLICATE_ANSWER,
    );
  });
});
