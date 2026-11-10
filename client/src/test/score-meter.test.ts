import { cleanup, render, screen } from "@testing-library/svelte";
import { afterEach, describe, expect, it } from "vitest";
import ScoreMeter from "#lib/components/ui/ScoreMeter.svelte";

afterEach(cleanup);

describe("ScoreMeter", () => {
  it("is named by its label and shows the figure", () => {
    render(ScoreMeter, { value: 4, max: 5, label: "Score 4 of 5", text: "4 of 5" });

    expect(screen.getByRole("img", { name: "Score 4 of 5" })).toBeInTheDocument();
    expect(screen.getByText("4 of 5")).toBeInTheDocument();
  });

  it("fills as many segments as the score, of as many as the scale", () => {
    const { container } = render(ScoreMeter, { value: 3, max: 5, label: "x", text: "3 of 5" });

    expect(container.querySelectorAll(".segment")).toHaveLength(5);
    expect(container.querySelectorAll(".segment.filled")).toHaveLength(3);
  });
});
