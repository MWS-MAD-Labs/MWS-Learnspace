import { cleanup, render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import Switch from "#lib/components/ui/Switch.svelte";

afterEach(cleanup);

describe("Switch", () => {
  it("is a switch named by its label, that says which way it is set", () => {
    render(Switch, { id: "s", label: "Family portal", stateLabel: "Open for families", checked: true });

    expect(screen.getByRole("switch", { name: "Family portal" })).toBeChecked();
    expect(screen.getByText("Open for families")).toBeInTheDocument();
  });

  it("asks for the opposite of how it is set, and does nothing while disabled", async () => {
    const onchange = vi.fn();
    const { rerender } = render(Switch, { id: "s", label: "Family portal", checked: false, onchange });

    await userEvent.click(screen.getByRole("switch"));
    expect(onchange).toHaveBeenCalledWith(true);

    await rerender({ id: "s", label: "Family portal", checked: false, disabled: true, onchange });
    await userEvent.click(screen.getByRole("switch"));
    expect(onchange).toHaveBeenCalledTimes(1);
  });
});
