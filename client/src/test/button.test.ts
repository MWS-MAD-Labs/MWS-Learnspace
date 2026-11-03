import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { Plus } from "@lucide/svelte";
import { describe, expect, it, vi } from "vitest";
import Button from "#lib/components/ui/Button.svelte";
import { ButtonType, ButtonVariant } from "#lib/constants/ui.ts";

describe("Button", () => {
  it("renders the label as a button", () => {
    render(Button, { label: "Save" });
    expect(screen.getByRole("button", { name: "Save" })).toHaveAttribute("type", ButtonType.BUTTON);
  });

  it.each(Object.values(ButtonVariant))("applies the %s variant", (variant) => {
    render(Button, { label: "Save", variant });
    expect(screen.getByRole("button")).toHaveClass(variant);
  });

  it("defaults to the pill variant", () => {
    render(Button, { label: "Save" });
    expect(screen.getByRole("button")).toHaveClass(ButtonVariant.DEFAULT);
  });

  it("calls onclick", async () => {
    const onclick = vi.fn();
    render(Button, { label: "Save", onclick });
    await userEvent.click(screen.getByRole("button"));
    expect(onclick).toHaveBeenCalledOnce();
  });

  it("shows a spinner and blocks clicks while loading", async () => {
    const onclick = vi.fn();
    render(Button, { label: "Save", loading: true, onclick });
    const button = screen.getByRole("button");

    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");
    expect(screen.getByTestId("button-spinner")).toBeInTheDocument();
    await userEvent.click(button);
    expect(onclick).not.toHaveBeenCalled();
  });

  it("blocks clicks when disabled", async () => {
    const onclick = vi.fn();
    render(Button, { label: "Save", disabled: true, onclick });
    await userEvent.click(screen.getByRole("button"));
    expect(onclick).not.toHaveBeenCalled();
  });

  it("renders no icon without the icon prop", () => {
    const { container } = render(Button, { label: "Save" });
    expect(container.querySelector(".icon")).toBeNull();
    expect(screen.getByRole("button")).not.toHaveClass("has-icon");
  });

  it("renders the mobile icon and keeps the label accessible", () => {
    const { container } = render(Button, { label: "Add", icon: Plus });
    expect(container.querySelector(".icon svg")).not.toBeNull();
    expect(screen.getByRole("button", { name: "Add" })).toHaveClass("has-icon");
  });

  it("submits forms with type submit", () => {
    render(Button, { label: "Save", type: ButtonType.SUBMIT });
    expect(screen.getByRole("button")).toHaveAttribute("type", ButtonType.SUBMIT);
  });

  it("passes expanded and controls to the button", () => {
    render(Button, { label: "Menu", expanded: true, controls: "app-sidebar" });
    const button = screen.getByRole("button");
    expect(button).toHaveAttribute("aria-expanded", "true");
    expect(button).toHaveAttribute("aria-controls", "app-sidebar");
  });
});
