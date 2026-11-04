import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import SegmentedControl from "#lib/components/ui/SegmentedControl.svelte";

const options = [
  { value: "day", label: "Day" },
  { value: "week", label: "Week" },
  { value: "month", label: "Month" },
];
const props = { id: "period", legend: "Period", options };

describe("SegmentedControl", () => {
  it("is a named group with one radio per option, the chosen one checked", () => {
    render(SegmentedControl, { ...props, value: "week" });

    expect(screen.getByRole("group", { name: "Period" })).toBeInTheDocument();
    expect(screen.getAllByRole("radio").map((radio) => (radio as HTMLInputElement).checked)).toEqual([false, true, false]);
  });

  it("tells which option was picked", async () => {
    const onchange = vi.fn();
    render(SegmentedControl, { ...props, value: "day", onchange });

    await userEvent.click(screen.getByRole("radio", { name: "Month" }));

    expect(onchange).toHaveBeenCalledWith("month");
  });

  it("can show its legend for a toolbar with labelled fields", () => {
    render(SegmentedControl, { ...props, value: "day", hideLegend: false });
    expect(screen.getByText("Period")).not.toHaveClass("hidden");
  });

  it("moves with the arrow keys", async () => {
    const onchange = vi.fn();
    render(SegmentedControl, { ...props, value: "day", onchange });

    screen.getByRole("radio", { name: "Day" }).focus();
    await userEvent.keyboard("{ArrowRight}");

    expect(onchange).toHaveBeenCalledWith("week");
  });
});
