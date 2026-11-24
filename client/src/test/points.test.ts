import { render, screen } from "@testing-library/svelte";
import { describe, expect, it } from "vitest";
import PointList from "#lib/components/ui/PointList.svelte";
import { LIMITS } from "#lib/constants/limits.ts";
import { canAddPoint, canRemovePoint, cleanPoints, enterAddsPoint, firstPoint, joinPoints, restPoints, splitPoints, withPointAdded, withPointChanged, withPointRemoved } from "#lib/utils/points.ts";

describe("points of a goal", () => {
  it("reads one point to a line, and text from before points as one point for each line", () => {
    expect(splitPoints("First\r\n\r\n  Second  \n")).toEqual(["First", "Second"]);
    expect(splitPoints("One long paragraph, with commas.")).toEqual(["One long paragraph, with commas."]);
    expect(splitPoints("")).toEqual([]);
    expect(joinPoints([" a ", "b"])).toBe("a\nb");
  });

  it("takes the first point as the headline and lists the rest", () => {
    expect(firstPoint("Greets\nWaits\nShares")).toBe("Greets");
    expect(restPoints("Greets\nWaits\nShares")).toEqual(["Waits", "Shares"]);
    expect(firstPoint("")).toBe("");
    expect(restPoints("Greets")).toEqual([]);
  });

  it("sends only the points that hold something, trimmed", () => {
    expect(cleanPoints(["  a ", "", "   ", "b"])).toEqual(["a", "b"]);
  });

  it("adds, changes and removes a point without touching the others", () => {
    expect(withPointAdded(["a"])).toEqual(["a", ""]);
    expect(withPointChanged(["a", "b"], 1, "c")).toEqual(["a", "c"]);
    expect(withPointChanged(["a"], 0, "x".repeat(LIMITS.IEP_POINT_MAX + 5))[0]).toHaveLength(LIMITS.IEP_POINT_MAX);
    expect(withPointRemoved(["a", "b", "c"], 1)).toEqual(["a", "c"]);
  });

  it("turns a line break typed into a point into a space, so a point is always one line", () => {
    expect(withPointChanged([""], 0, "First sentence.\nSecond sentence.", 1000)).toEqual(["First sentence. Second sentence."]);
    expect(withPointChanged([""], 0, "A\r\n\r\nB", 1000)).toEqual(["A B"]);
  });

  it("keeps a row to write in, and stops at the most points", () => {
    expect(withPointRemoved(["a"], 0)).toEqual([""]);
    const full = Array.from({ length: LIMITS.IEP_POINTS_MAX }, (_, i) => `p${i}`);
    expect(canAddPoint(full)).toBe(false);
    expect(withPointAdded(full)).toEqual(full);
    expect(canAddPoint(["a"])).toBe(true);
  });

  it("takes the most points and letters from the list that asks for them, not only from an IEP", () => {
    expect(canAddPoint(["a", "b", "c"], 3)).toBe(false);
    expect(canAddPoint(["a", "b", "c"], 4)).toBe(true);
    expect(withPointAdded(["a", "b", "c"], 3)).toEqual(["a", "b", "c"]);
    expect(withPointAdded(["a", "b"], 3)).toEqual(["a", "b", ""]);
    expect(withPointChanged(["a"], 0, "x".repeat(40), 30)[0]).toHaveLength(30);
    expect(enterAddsPoint("Enter", ["a", "b", "c"], 3)).toBe(false);
    expect(enterAddsPoint("Enter", ["a", "b"], 3)).toBe(true);
  });

  it("offers to remove a row unless it is the only one and empty", () => {
    expect(canRemovePoint([""])).toBe(false);
    expect(canRemovePoint(["a"])).toBe(true);
    expect(canRemovePoint(["", ""])).toBe(true);
  });

  it("takes Enter for a new point, only while there is room", () => {
    expect(enterAddsPoint("Enter", ["a"])).toBe(true);
    expect(enterAddsPoint("a", ["a"])).toBe(false);
    expect(enterAddsPoint("Enter", Array.from({ length: LIMITS.IEP_POINTS_MAX }, () => "p"))).toBe(false);
  });
});

describe("PointList", () => {
  it("shows one point as plain text and several as bullets", () => {
    const one = render(PointList, { points: ["Only one"] });
    expect(screen.queryByRole("list")).toBeNull();
    expect(screen.getByText("Only one")).toBeInTheDocument();
    one.unmount();
    render(PointList, { points: ["First", "Second"] });
    expect(screen.getAllByRole("listitem").map((item) => item.textContent)).toEqual(["First", "Second"]);
  });

  it("shows nothing for no points", () => {
    const { container } = render(PointList, { points: [] });
    expect(container.textContent?.trim()).toBe("");
  });
});
