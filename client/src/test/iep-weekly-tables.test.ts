import { render, screen, within } from "@testing-library/svelte";
import { describe, expect, it } from "vitest";
import IepWeeklyTables from "#lib/components/iep/IepWeeklyTables.svelte";
import { evidenceEntry, evidenceGoal, evidenceWeek } from "./iep-evidence-fixtures.ts";

const SECOND = "7a000000-0000-4000-8000-0000000000c2";
const labels = () => within(screen.getByRole("table")).getAllByRole("row").slice(1).map((row) => within(row).getAllByRole("cell")[0]?.textContent?.trim());

describe("the week as one table like the Plan", () => {
  it("puts each goal under the one before in a table of what is written and its words, then the notes", () => {
    const week = evidenceWeek({
      goals: [evidenceGoal({ number: 1 }), evidenceGoal({ id: SECOND, number: 2, goal_text: "Second goal" })],
      entries: [evidenceEntry({ score: 4 }), evidenceEntry({ goal_id: SECOND, score: 3, achievement_confirmed: true })],
    });
    render(IepWeeklyTables, { evidence: week });

    expect(screen.getAllByRole("table")).toHaveLength(1);
    expect(within(screen.getByRole("table")).getAllByRole("columnheader").map((cell) => cell.textContent?.trim())).toEqual(["Written", "Week"]);
    expect(labels().slice(0, 6)).toEqual(["Goal 1", "Strategy and Support", "Score", "Response / Outcome", "Achieved", "Goal 2"]);
    expect(labels().slice(-4)).toEqual(["Strengths", "Challenges", "Special Note", "Home-School"]);
    expect(screen.getByText("Second goal")).toBeInTheDocument();
    const rows = within(screen.getByRole("table")).getAllByRole("row").slice(1);
    expect(rows.filter((row) => row.classList.contains("start")).length).toBe(2);
    expect(screen.getByText("Yes")).toBeInTheDocument();
  });

  it("numbers the goals as the Plan IEP does", () => {
    render(IepWeeklyTables, { evidence: evidenceWeek({ goals: [evidenceGoal({ short_goal_number: "1.1" }), evidenceGoal({ id: SECOND, number: 2, short_goal_number: "2.1" })], entries: [] }) });

    expect(labels().filter((label) => label?.startsWith("Goal"))).toEqual(["Goal 1.1", "Goal 2.1"]);
  });

  it("does not number a single goal", () => {
    render(IepWeeklyTables, { evidence: evidenceWeek() });

    expect(labels()[0]).toBe("Goal");
  });
});
