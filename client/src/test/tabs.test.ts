import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

vi.mock("$app/navigation", () => ({ goto: vi.fn() }));

const { default: Tabs } = await import("#lib/components/ui/Tabs.svelte");
const { default: ActionsMenu } = await import("#lib/components/ui/ActionsMenu.svelte");
const { fitTabs } = await import("#lib/utils/tabs.ts");

const sources = import.meta.glob("/src/lib/components/ui/{Tabs,TabRow}.svelte", { query: "?raw", import: "default", eager: true }) as Record<string, string>;

describe("Tabs", () => {
  it("links every tab and marks the current one", () => {
    render(Tabs, { label: "Sections", tabs: [{ label: "One", href: "/one" }, { label: "Two", href: "/two" }], current: "/two" });

    expect(screen.getByRole("navigation", { name: "Sections" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "One" })).not.toHaveAttribute("aria-current");
    expect(screen.getByRole("link", { name: "Two" })).toHaveAttribute("aria-current", "page");
    expect(screen.queryByRole("button", { name: "More Tabs" })).toBeNull();
  });

  it("shows a locked tab in its place with a lock and what opens it, and no link to follow", () => {
    render(Tabs, { label: "Sections", tabs: [{ label: "One", href: "/one" }, { label: "Two", href: "/two", locked: true, title: "Opens later" }], current: "/one" });

    expect(screen.queryByRole("link", { name: "Two" })).toBeNull();
    const locked = screen.getByText("Two", { selector: "[aria-disabled]" });
    expect(locked).toHaveAttribute("aria-disabled", "true");
    expect(locked).toHaveAttribute("title", "Opens later");
    expect(locked.querySelector("svg")).not.toBeNull();
  });

  it("never scrolls, on any screen", () => {
    for (const source of Object.values(sources)) expect(source).not.toMatch(/overflow-x:\s*(auto|scroll)/);
  });
});

describe("fitTabs", () => {
  const widths = [80, 80, 80, 80, 80];

  it("keeps every tab when all of them fit, with no More", () => {
    expect(fitTabs(widths, 0, 480, 60)).toEqual([0, 1, 2, 3, 4]);
  });

  it("keeps every tab before the row is measured", () => {
    expect(fitTabs(widths, 0, 0, 60)).toEqual([0, 1, 2, 3, 4]);
  });

  it("keeps the first tabs that fit with More after them", () => {
    // 3 tabs and More: 3 * (80 + 20) + 60 = 360.
    expect(fitTabs(widths, 0, 370, 60)).toEqual([0, 1, 2]);
  });

  it("keeps the active tab in the row even when it is far along", () => {
    expect(fitTabs(widths, 4, 370, 60)).toEqual([0, 1, 4]);
  });

  it("keeps the active tab alone when nothing else fits", () => {
    expect(fitTabs(widths, 2, 100, 60)).toEqual([2]);
  });
});

describe("ActionsMenu with a word", () => {
  it("opens from a text button and runs the chosen item", async () => {
    const action = vi.fn();
    render(ActionsMenu, { id: "more", label: "More Tabs", text: "More", items: [{ label: "Monthly Report", action }] });

    const trigger = screen.getByRole("button", { name: "More Tabs" });
    expect(trigger).toHaveTextContent("More");
    await userEvent.click(trigger);
    await userEvent.click(screen.getByRole("menuitem", { name: "Monthly Report" }));
    expect(action).toHaveBeenCalledOnce();
  });
});
