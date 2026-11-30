import { describe, expect, it } from "vitest";
import { LIMITS } from "#lib/constants/limits.ts";
import { cleanPoints, draftRecommendations, samePoints } from "#lib/utils/iep-narrative.ts";

const week = (week_starting: string, strengths: string, challenges: string, home_school_points: string[] = []) => ({ week_starting, strengths, challenges, special_note: null, home_school_points });

describe("the points for the parents drafted from the weeks", () => {
  const notes = [week("2026-10-12", "Calm start", "", ["Read together", "Practise names"]), week("2026-10-05", "Asked for a break", "Slow to begin", ["read together"])];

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
