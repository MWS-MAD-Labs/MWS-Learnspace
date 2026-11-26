import { describe, expect, it } from "vitest";
import { LIMITS } from "#lib/constants/limits.ts";
import { cleanPoints, draftObservation, draftRecommendations, samePoints } from "#lib/utils/iep-narrative.ts";

const week = (week_starting: string, strengths: string, challenges: string, home_school_points: string[] = []) => ({ week_starting, strengths, challenges, special_note: null, home_school_points });

describe("a draft of a month made from its weeks", () => {
  const notes = [week("2026-10-12", "Calm start", "", ["Read together", "Practise names"]), week("2026-10-05", "Asked for a break", "Slow to begin", ["read together"])];

  it("tells the observation week by week, the first week first, leaving out the weeks that say nothing", () => {
    const text = draftObservation([...notes, week("2026-10-19", "", "")]);

    expect(text.split("\n\n")).toHaveLength(2);
    expect(text.indexOf("Asked for a break")).toBeLessThan(text.indexOf("Calm start"));
    expect(text).toContain("Asked for a break Slow to begin");
  });

  it("stays within the limit of the narrative", () => {
    expect(draftObservation([week("2026-10-05", "x".repeat(LIMITS.IEP_NARRATIVE_MAX + 50), "")]).length).toBe(LIMITS.IEP_NARRATIVE_MAX);
  });

  it("gathers the points for the parents once each whatever the case, the first week first, and no more than a report holds", () => {
    expect(draftRecommendations(notes)).toEqual(["read together", "Practise names"]);
    const many = [week("2026-10-05", "", "", Array.from({ length: LIMITS.IEP_RECOMMENDATIONS_MAX + 3 }, (_, index) => `Point ${index}`))];
    expect(draftRecommendations(many)).toHaveLength(LIMITS.IEP_RECOMMENDATIONS_MAX);
  });

  it("compares lists of points without the spaces and the empty ones", () => {
    expect(cleanPoints([" a ", " ", "b"])).toEqual(["a", "b"]);
    expect(samePoints(["a ", ""], ["a"])).toBe(true);
    expect(samePoints(["a"], ["a", "b"])).toBe(false);
  });
});
