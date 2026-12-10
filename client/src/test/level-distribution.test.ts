import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import LevelDistribution from "#lib/components/ui/LevelDistribution.svelte";
import { LevelTone } from "#lib/constants/ui.ts";
import { distributionLabel, levelSegments } from "#lib/utils/level-distribution.ts";

const student = (label: string) => ({ label });
const levels = [
  { key: "1", label: "Exploring", tone: LevelTone.LOW, students: [student("Alya"), student("Bima")] },
  { key: "2", label: "Emerging", tone: LevelTone.MID, students: [] },
  { key: "3", label: "Thriving", tone: LevelTone.HIGH, students: [student("Citra"), student("Dewi"), student("Eka")] },
  { key: "none", label: "Not Assessed", tone: LevelTone.NONE, students: [student("Fajar"), student("Gita"), student("Hana")] },
];

describe("levelSegments", () => {
  it("gives each level its count and share of the class", () => {
    const segments = levelSegments(levels);
    expect(segments.map((segment) => segment.count)).toEqual([2, 0, 3, 3]);
    expect(segments.map((segment) => segment.share)).toEqual([25, 0, 37.5, 37.5]);
    expect(distributionLabel(segments)).toBe("2 Exploring, 0 Emerging, 3 Thriving, 3 Not Assessed");
  });

  it("draws nothing when nobody is counted", () => {
    expect(levelSegments([{ ...levels[1]! }]).map((segment) => segment.share)).toEqual([0]);
  });
});

describe("LevelDistribution", () => {
  it("draws a segment per level with students and names the bar", () => {
    const { container } = render(LevelDistribution, { id: "o1", levels });
    expect(screen.getByRole("img", { name: "2 Exploring, 0 Emerging, 3 Thriving, 3 Not Assessed" })).toBeInTheDocument();
    expect(container.querySelectorAll(".segment")).toHaveLength(3);
  });

  it("opens the students of a level from its count, and an empty level is plain text", async () => {
    render(LevelDistribution, { id: "o1", levels });
    expect(screen.queryByRole("button", { name: "0 Emerging" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "3 Thriving" }));
    const list = screen.getByRole("dialog", { name: "Thriving" });
    expect(list).toHaveTextContent("Citra");
    expect(list).toHaveTextContent("Eka");
  });
});
