import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import Checkbox from "#lib/components/ui/Checkbox.svelte";

describe("Checkbox", () => {
  it("is named by its label and tells when it is ticked", async () => {
    const onchange = vi.fn();
    render(Checkbox, { id: "agree", label: "Read Aloud", onchange });

    await userEvent.click(screen.getByRole("checkbox", { name: "Read Aloud" }));

    expect(onchange).toHaveBeenCalledWith(true);
  });

  it("keeps the label for screen readers only when it is hidden", () => {
    render(Checkbox, { id: "agree", label: "Read Aloud", hideLabel: true });

    expect(screen.getByRole("checkbox", { name: "Read Aloud" })).toBeInTheDocument();
    expect(screen.getByText("Read Aloud")).toHaveClass("hidden");
  });

  it("shows the label by default", () => {
    render(Checkbox, { id: "agree", label: "Read Aloud" });

    expect(screen.getByText("Read Aloud")).not.toHaveClass("hidden");
  });

  it("is square unless it is asked to be round", () => {
    const { container, rerender } = render(Checkbox, { id: "agree", label: "Read Aloud" });
    expect(container.querySelector(".box")).not.toHaveClass("round");

    rerender({ id: "agree", label: "Read Aloud", round: true });
    expect(container.querySelector(".box")).toHaveClass("round");
  });
});
