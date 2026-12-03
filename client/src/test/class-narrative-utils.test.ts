import { describe, expect, it } from "vitest";
import { ReviewStage } from "#lib/constants/class-narrative.ts";
import { narrativeTrail, waitingFor } from "#lib/utils/class-narrative.ts";
import type { NarrativeReview } from "#lib/validation/class-narrative.ts";

describe("who a narrative waits for", () => {
  it("names the stage only when the unit has more than one", () => {
    expect(waitingFor({ stages: [ReviewStage.COORDINATOR], stage: ReviewStage.COORDINATOR })).toBeNull();
    expect(waitingFor({ stages: [ReviewStage.COORDINATOR, ReviewStage.PRINCIPAL], stage: null })).toBeNull();
    expect(waitingFor({ stages: [ReviewStage.COORDINATOR, ReviewStage.VICE_PRINCIPAL, ReviewStage.PRINCIPAL], stage: ReviewStage.VICE_PRINCIPAL })).toBe("Waiting for the Vice Principal");
  });

  it("says in the trail at which stage a decision was made", () => {
    const entry = (decision: string, stage: ReviewStage | null) => ({ decision, comment: "", stage, actor_name: "E", created_at: "2026-11-05T03:00:00.000Z" }) as NarrativeReview;
    expect(narrativeTrail([entry("APPROVED", ReviewStage.COORDINATOR), entry("SUBMITTED", null)]).map((row) => row.what)).toEqual(["Approved (Coordinator)", "Sent to Editor"]);
  });
});
