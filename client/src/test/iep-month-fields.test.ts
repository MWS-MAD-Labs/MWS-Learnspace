import { describe, expect, it } from "vitest";
import { monthFieldRows, type MonthGoalRow } from "#lib/utils/iep-month.ts";

const entry = (score: number) => ({ score, strategy_support: "Cards", response_outcome: `Outcome ${score}` }) as never;
const goal = (id: string, number: number): MonthGoalRow => ({ id, number, text: `Goal text ${number}`, achieved: false, first: entry(2), latest: entry(4), scores: [], byWeek: { "2026-07-06": 2, "2026-07-13": 4 } });
const weeks = [{ key: "2026-07-06", label: "Week 1", title: "6 Jul" }, { key: "2026-07-13", label: "Week 2", title: "13 Jul" }];

describe("the month as rows like the week", () => {
  it("puts each goal under the one before, numbers only the goal, and marks where a goal begins", () => {
    const rows = monthFieldRows([goal("a", 1), goal("b", 2)], weeks);

    expect(rows.slice(0, 8).map((row) => row.label)).toEqual(["Goal 1", "Strategy and Support", "Score Week 1", "Score Week 2", "Month Score", "First week", "Latest week", "Achieved"]);
    expect(rows[8]!.label).toBe("Goal 2");
    expect(rows.filter((row) => row.start).map((row) => row.label)).toEqual(["Goal 2"]);
  });

  it("does not number a single goal", () => {
    expect(monthFieldRows([goal("a", 1)], weeks)[0]!.label).toBe("Goal");
  });
});
