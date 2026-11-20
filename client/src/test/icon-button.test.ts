import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { ChevronLeft } from "@lucide/svelte";
import { describe, expect, it, vi } from "vitest";
import IconButton from "#lib/components/ui/IconButton.svelte";
import { WeekdayName } from "#lib/constants/copy.ts";
import { weekdayName } from "#lib/utils/school-date.ts";

describe("IconButton", () => {
  it("is named and explained by its label, since it has no text", async () => {
    const onclick = vi.fn();
    render(IconButton, { label: "Previous School Day", icon: ChevronLeft, onclick });

    const button = screen.getByRole("button", { name: "Previous School Day" });
    expect(button).toHaveAttribute("title", "Previous School Day");
    expect(button).toHaveTextContent("");
    await userEvent.click(button);
    expect(onclick).toHaveBeenCalledOnce();
  });

  it("can be disabled", async () => {
    const onclick = vi.fn();
    render(IconButton, { label: "Next", icon: ChevronLeft, disabled: true, onclick });

    await userEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(onclick).not.toHaveBeenCalled();
  });
});

describe("weekdayName", () => {
  it.each([
    ["2026-11-01", WeekdayName.SUNDAY],
    ["2026-11-02", WeekdayName.MONDAY],
    ["2026-11-06", WeekdayName.FRIDAY],
    ["2026-10-31", WeekdayName.SATURDAY],
  ])("names %s %s", (date, name) => {
    expect(weekdayName(date)).toBe(name);
  });
});

it("keeps the bare burgundy icon to the ghost variant and a small box to the compact size", async () => {
  const { default: IconButton } = await import("#lib/components/ui/IconButton.svelte");
  const { Plus } = await import("@lucide/svelte");
  const { ButtonVariant, IconButtonSize } = await import("#lib/constants/ui.ts");
  render(IconButton, { label: "Bare", icon: Plus, variant: ButtonVariant.GHOST, size: IconButtonSize.COMPACT });

  expect(screen.getByRole("button", { name: "Bare" })).toHaveClass("ghost", "compact");
});
