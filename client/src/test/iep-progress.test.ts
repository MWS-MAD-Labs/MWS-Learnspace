import { describe, expect, it } from "vitest";
import { GOAL_COLORS, goalColor, hasScores, overviewTiles, progressSummary, progressWeeks, weeksTile } from "#lib/utils/iep-progress.ts";
import { iepProgress } from "./iep-fixtures.ts";

describe("the progress of a student", () => {
  it("puts the weeks that hold a score in order, each once", () => {
    expect(progressWeeks(iepProgress().goals)).toEqual(["2026-10-19", "2026-10-26"]);
    expect(progressWeeks([])).toEqual([]);
  });

  it("knows whether any goal has a score", () => {
    expect(hasScores(iepProgress().goals)).toBe(true);
    expect(hasScores(iepProgress().goals.map((goal) => ({ ...goal, points: [] })))).toBe(false);
  });

  it("describes the chart in words, and says when it is empty", () => {
    expect(progressSummary(iepProgress().goals)).toBe("Scores per Goal, 19 Oct to 26 Oct. Greets a classmate by name: Score 4, 2. Asks for a break with a card: Score 5, 1.");
    expect(progressSummary(iepProgress().goals.map((goal) => ({ ...goal, points: [] })))).toBe("Scores per Goal. No week has been submitted yet.");
  });

  it("gives each goal a colour in turn, starting over after the last", () => {
    expect(goalColor(0)).toBe(GOAL_COLORS[0]);
    expect(goalColor(GOAL_COLORS.length)).toBe(GOAL_COLORS[0]);
    expect(new Set(GOAL_COLORS.map((_, index) => goalColor(index))).size).toBe(GOAL_COLORS.length);
  });

  it("writes the weeks as written of expected, or a dash when no semester runs", () => {
    expect(weeksTile(2, 4)).toBe("2 of 4");
    expect(weeksTile(null, null)).toBe("-");
    expect(weeksTile(2, null)).toBe("-");
  });

  it("lists the tiles, with the reports waiting only for a reviewer", () => {
    const summary = iepProgress().summary;

    expect(overviewTiles(summary, false).map((tile) => [tile.label, tile.value])).toEqual([["Active Goals", "1"], ["Achieved Goals", "1"], ["Weeks Submitted", "2 of 4"]]);
    expect(overviewTiles({ ...summary, reports_awaiting_review: 3 }, true).at(-1)).toEqual({ label: "Awaiting Your Review", value: "3" });
  });
});
