import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import CheckboxGroup from "#lib/components/ui/CheckboxGroup.svelte";

const options = [
  { value: "mon", label: "Mon" },
  { value: "tue", label: "Tue" },
  { value: "wed", label: "Wed" },
];
const props = { id: "days", legend: "Days", options };

describe("CheckboxGroup", () => {
  it("is a named group with one checkbox per option, the picked ones checked", () => {
    render(CheckboxGroup, { ...props, values: ["tue"] });

    expect(screen.getByRole("group", { name: "Days" })).toBeInTheDocument();
    expect(screen.getAllByRole("checkbox").map((box) => (box as HTMLInputElement).checked)).toEqual([false, true, false]);
  });

  it("gives the picked values in the order of the options, whatever order they were clicked in", async () => {
    const onchange = vi.fn();
    render(CheckboxGroup, { ...props, values: ["wed"], onchange });

    await userEvent.click(screen.getByRole("checkbox", { name: "Mon" }));

    expect(onchange).toHaveBeenCalledWith(["mon", "wed"]);
  });

  it("takes a value out when it is unchecked", async () => {
    const onchange = vi.fn();
    render(CheckboxGroup, { ...props, values: ["mon", "tue"], onchange });

    await userEvent.click(screen.getByRole("checkbox", { name: "Mon" }));

    expect(onchange).toHaveBeenCalledWith(["tue"]);
  });

  it("shows an error and links it to the group", () => {
    render(CheckboxGroup, { ...props, error: "Pick at least one day." });

    expect(screen.getByText("Pick at least one day.")).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Days" })).toHaveAccessibleDescription("Pick at least one day.");
  });
});
