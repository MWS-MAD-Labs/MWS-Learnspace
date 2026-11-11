import { describe, expect, it } from "bun:test";
import { sameGoal } from "../utils/iep-goal";
import { joinPoints, pointsKey, splitPoints } from "../utils/iep-points";

describe("points of a goal", () => {
  it("keeps the points one to a line and reads them back in order", () => {
    expect(joinPoints([" Greets a friend ", "Waits a turn"])).toBe("Greets a friend\nWaits a turn");
    expect(splitPoints("Greets a friend\nWaits a turn")).toEqual(["Greets a friend", "Waits a turn"]);
  });

  it("reads text from before points as one point for each line, and drops empty lines", () => {
    expect(splitPoints("One long paragraph, with commas.")).toEqual(["One long paragraph, with commas."]);
    expect(splitPoints("First\r\n\r\n  Second  \n")).toEqual(["First", "Second"]);
    expect(splitPoints("")).toEqual([]);
  });

  it("compares points without capitals or extra spaces, whatever their order", () => {
    expect(pointsKey(["Greets  a Friend", "Waits a turn"])).toBe(pointsKey(["waits a turn", " greets a friend"]));
    expect(pointsKey(["Greets a friend"])).not.toBe(pointsKey(["Greets a friend", "Waits a turn"]));
  });

  it("takes two goals for the same goal when their points match and their days overlap", () => {
    const a = { goal_points: ["Greets a friend", "Waits a turn"], effective_from: "2026-09-01", effective_to: "2026-09-30" };
    expect(sameGoal(a, { ...a, goal_points: ["waits a turn", "GREETS a friend"], effective_from: "2026-09-30", effective_to: "2026-10-31" })).toBe(true);
    expect(sameGoal(a, { ...a, effective_from: "2026-10-01", effective_to: "2026-10-31" })).toBe(false);
    expect(sameGoal(a, { ...a, goal_points: ["Greets a friend"] })).toBe(false);
  });
});
