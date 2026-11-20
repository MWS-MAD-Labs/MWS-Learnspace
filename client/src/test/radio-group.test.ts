import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import RadioGroup from "#lib/components/ui/RadioGroup.svelte";

const options = [
  { value: "a", label: "Always" },
  { value: "n", label: "Never" },
];
const props = { id: "rate", legend: "How often", options };

describe("RadioGroup", () => {
  it("is a named group with one radio per option, the chosen one checked", () => {
    render(RadioGroup, { ...props, value: "n" });

    expect(screen.getByRole("group", { name: "How often" })).toBeInTheDocument();
    expect(screen.getAllByRole("radio").map((radio) => (radio as HTMLInputElement).checked)).toEqual([false, true]);
  });

  it("tells which option was picked", async () => {
    const onchange = vi.fn();
    render(RadioGroup, { ...props, onchange });

    await userEvent.click(screen.getByRole("radio", { name: "Always" }));

    expect(onchange).toHaveBeenCalledWith("a");
  });

  it("keeps a disabled option from being picked while the others still can be", async () => {
    const onchange = vi.fn();
    render(RadioGroup, { ...props, options: [{ value: "a", label: "Always" }, { value: "n", label: "Never", disabled: true }], onchange });

    await userEvent.click(screen.getByRole("radio", { name: "Never" }));
    expect(onchange).not.toHaveBeenCalled();
    expect(screen.getByRole("radio", { name: "Never" })).toBeDisabled();

    await userEvent.click(screen.getByRole("radio", { name: "Always" }));
    expect(onchange).toHaveBeenCalledWith("a");
  });

  it("can not be changed when disabled", async () => {
    const onchange = vi.fn();
    render(RadioGroup, { ...props, disabled: true, onchange });

    expect(screen.getByRole("radio", { name: "Never" })).toBeDisabled();
    await userEvent.click(screen.getByRole("radio", { name: "Never" }));
    expect(onchange).not.toHaveBeenCalled();
  });

  it("moves between options with the arrow keys", async () => {
    const onchange = vi.fn();
    render(RadioGroup, { ...props, value: "a", onchange });

    screen.getByRole("radio", { name: "Always" }).focus();
    await userEvent.keyboard("{ArrowRight}");

    expect(onchange).toHaveBeenCalledWith("n");
  });

  it("shows the legend as a heading and the options one under the other when stacked, with a detail line under each label", () => {
    render(RadioGroup, { ...props, stacked: true, options: [{ value: "a", label: "Always", detail: "Every time" }, { value: "n", label: "Never" }] });

    expect(screen.getByText("How often")).toHaveClass("shown");
    expect(screen.getByText("Every time")).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /^Always/ })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /^Always/ }).closest(".options")).toHaveClass("stacked");
  });

  it("keeps the legend for screen readers only, and the options in a row, unless stacked", () => {
    render(RadioGroup, props);

    expect(screen.getByText("How often")).not.toHaveClass("shown");
    expect(screen.getAllByRole("radio")[0]!.closest(".options")).not.toHaveClass("stacked");
  });
});
