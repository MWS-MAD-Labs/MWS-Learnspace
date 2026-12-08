import { render, screen, within } from "@testing-library/svelte";
import { describe, expect, it } from "vitest";
import IepWeeklyTables from "#lib/components/iep/IepWeeklyTables.svelte";
import { evidenceEntry, evidenceGoal, evidenceWeek } from "./iep-evidence-fixtures.ts";

const SECOND = "7a000000-0000-4000-8000-0000000000c2";

describe("the goals of the week as a table", () => {
  it("has a row for each goal and the things written side by side", () => {
    const week = evidenceWeek({
      goals: [evidenceGoal({ number: 1 }), evidenceGoal({ id: SECOND, number: 2, goal_text: "Second goal" })],
      entries: [evidenceEntry({ score: 4 }), evidenceEntry({ goal_id: SECOND, score: 3, achievement_confirmed: true })],
    });
    render(IepWeeklyTables, { evidence: week });

    const table = screen.getAllByRole("table")[0]!;
    expect(within(table).getAllByRole("columnheader").map((cell) => cell.textContent?.trim())).toEqual(["Goal", "Goal", "Strategy and Support", "Score", "Response / Outcome", "Achieved"]);
    const rows = within(table).getAllByRole("row").slice(1);
    expect(rows).toHaveLength(2);
    expect(within(rows[0]!).getByText("Goal 1")).toBeInTheDocument();
    expect(within(rows[1]!).getByText("Goal 2")).toBeInTheDocument();
    expect(within(rows[1]!).getByText("3")).toBeInTheDocument();
    expect(within(rows[1]!).getByText("Yes")).toBeInTheDocument();
  });
});
