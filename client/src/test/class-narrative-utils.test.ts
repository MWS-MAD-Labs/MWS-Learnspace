import { describe, expect, it } from "vitest";
import { narrativeTrail, waitingFor } from "#lib/utils/class-narrative.ts";
import type { NarrativeReview } from "#lib/validation/class-narrative.ts";

const reviewer = (n: number, approved = false) => ({ id: `1a000000-0000-4000-8000-00000000000${n}`, name: `R${n}`, approved });

describe("who a narrative waits for", () => {
  it("names the phase and how many of its reviewers approved, only when more than one person or phase is involved", () => {
    expect(waitingFor({ phases: [{ position: 0, reviewers: [reviewer(1)] }], phase: 0 })).toBeNull();
    expect(waitingFor({ phases: [{ position: 0, reviewers: [reviewer(1)] }, { position: 1, reviewers: [reviewer(2)] }], phase: null })).toBeNull();
    expect(waitingFor({ phases: [{ position: 0, reviewers: [reviewer(1)] }, { position: 1, reviewers: [reviewer(2)] }], phase: 1 })).toBe("Waiting for Phase 2");
    expect(waitingFor({ phases: [{ position: 0, reviewers: [reviewer(1, true), reviewer(2)] }], phase: 0 })).toBe("Waiting for Phase 1 (1 of 2 approved)");
  });

  it("says in the trail at which phase a decision was made", () => {
    const entry = (decision: string, phase: number | null) => ({ decision, comment: "", phase, actor_name: "E", created_at: "2026-11-05T03:00:00.000Z" }) as NarrativeReview;
    expect(narrativeTrail([entry("APPROVED", 0), entry("SUBMITTED", null)]).map((row) => row.what)).toEqual(["Approved (Phase 1)", "Sent to Editor"]);
  });
});
