import { describe, expect, it } from "vitest";
import { goalScoreRows, overviewTiles, weeksTile } from "#lib/utils/iep-progress.ts";
import { iepProgress } from "./iep-fixtures.ts";

describe("the progress of a student", () => {
  it("makes a row for each goal with its number, its latest score and whether it is reached", () => {
    expect(goalScoreRows(iepProgress().goals).map((row) => [row.number, row.text, row.score, row.achieved])).toEqual([
      [1, "Greets a classmate by name", 4, false],
      [2, "Asks for a break with a card", 5, true],
    ]);
  });

  it("has no score for a goal whose week was not written", () => {
    expect(goalScoreRows(iepProgress().goals.map((goal) => ({ ...goal, points: [] }))).map((row) => row.score)).toEqual([null, null]);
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
