import { render, screen } from "@testing-library/svelte";
import { describe, expect, it } from "vitest";
import Tabs from "#lib/components/ui/Tabs.svelte";

describe("Tabs", () => {
  it("links every tab and marks the current one", () => {
    render(Tabs, { label: "Sections", tabs: [{ label: "One", href: "/one" }, { label: "Two", href: "/two" }], current: "/two" });

    expect(screen.getByRole("navigation", { name: "Sections" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "One" })).not.toHaveAttribute("aria-current");
    expect(screen.getByRole("link", { name: "Two" })).toHaveAttribute("aria-current", "page");
  });
});
