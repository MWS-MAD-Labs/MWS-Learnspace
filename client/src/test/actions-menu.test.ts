import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import ActionsMenu from "#lib/components/ui/ActionsMenu.svelte";

it("runs an action before closing the floating menu", async () => {
  const action = vi.fn();
  render(ActionsMenu, { id: "actions", label: "Row Actions", items: [{ label: "History", action }] });

  await userEvent.click(screen.getByRole("button", { name: "Row Actions" }));
  await userEvent.click(screen.getByRole("menuitem", { name: "History" }));

  expect(action).toHaveBeenCalledOnce();
  expect(screen.queryByRole("menu")).toBeNull();
});

it("shows a horizontal three dot button with no background of its own", () => {
  render(ActionsMenu, { id: "actions", label: "Row Actions", items: [{ label: "Details", action: vi.fn() }] });

  const trigger = screen.getByRole("button", { name: "Row Actions" });

  expect(trigger).toHaveClass("ghost");
  expect(trigger.querySelector("svg")).toHaveClass("lucide-ellipsis");
});

it("is a small icon, like the single action of a row", () => {
  render(ActionsMenu, { id: "actions", label: "Row Actions", items: [{ label: "Details", action: vi.fn() }] });

  expect(screen.getByRole("button", { name: "Row Actions" })).toHaveClass("compact");
});
