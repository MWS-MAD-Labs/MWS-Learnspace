import { cleanup, render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { CLAMP_CHARS, goalScores, isClamped } from "#lib/utils/iep-report.ts";
import { reportSnapshot } from "./iep-report-fixtures.ts";

const { default: ScoreStrip } = await import("#lib/components/iep/ScoreStrip.svelte");
const { default: ClampedText } = await import("#lib/components/iep/ClampedText.svelte");

afterEach(cleanup);

describe("the scores of a goal over the weeks", () => {
  it("lists the score of each week the goal was written, the oldest first", () => {
    const first = reportSnapshot().entries[0]!;
    const snapshot = reportSnapshot({
      entries: [
        { ...first, entry_id: "e7a10000-0000-4000-8000-000000000003", week_starting: "2026-09-21", score: 5 },
        { ...first, week_starting: "2026-09-07", score: 2 },
        { ...first, entry_id: "e7a10000-0000-4000-8000-000000000002", goal_id: "7b3f0000-0000-4000-8000-0000000000ff", week_starting: "2026-09-07", score: 1 },
      ],
    });

    expect(goalScores(snapshot, first.goal_id)).toEqual([{ week: "2026-09-07", score: 2 }, { week: "2026-09-21", score: 5 }]);
  });

  it("cuts a text only when it is longer than the limit", () => {
    expect(isClamped("x".repeat(CLAMP_CHARS))).toBe(false);
    expect(isClamped("x".repeat(CLAMP_CHARS + 1))).toBe(true);
    expect(isClamped("   ")).toBe(false);
  });
});

describe("the strip of scores", () => {
  it("draws a bar for each week and says every score to a reader that does not see them", () => {
    render(ScoreStrip, { scores: [{ week: "2026-09-07", score: 2 }, { week: "2026-09-14", score: 4 }] });

    const strip = screen.getByRole("img");
    expect(strip).toHaveAccessibleName(/Scores by week: .*2 Emerging, .*4 Consistent/);
    expect(strip.querySelectorAll(".bar")).toHaveLength(2);
    expect(strip.querySelectorAll(".bar.last")).toHaveLength(1);
  });

  it("draws nothing for a goal with no score", () => {
    render(ScoreStrip, { scores: [] });

    expect(screen.queryByRole("img")).toBeNull();
  });
});

describe("a text that is cut", () => {
  const long = "Ananda menunjukkan kemampuan secara konsisten dalam sebagian besar situasi. ".repeat(4);

  it("shows a short text whole, with no button", () => {
    render(ClampedText, { text: "Short" });

    expect(screen.getByText("Short")).toBeInTheDocument();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("cuts a long text and opens it whole with Read more, then closes it with Show less", async () => {
    render(ClampedText, { text: long });
    const text = screen.getByText(/Ananda menunjukkan/);

    expect(text).toHaveClass("cut");
    await userEvent.click(screen.getByRole("button", { name: "Read more" }));
    expect(text).not.toHaveClass("cut");
    expect(screen.getByRole("button", { name: "Show less" })).toHaveAttribute("aria-expanded", "true");
    await userEvent.click(screen.getByRole("button", { name: "Show less" }));
    expect(text).toHaveClass("cut");
  });

  it("is cut with no way to open it when it must stay on one line, and keeps the whole text as its title", () => {
    render(ClampedText, { text: long, lines: 1, expandable: false });

    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByText(/Ananda menunjukkan/)).toHaveAttribute("title", long);
  });
});
