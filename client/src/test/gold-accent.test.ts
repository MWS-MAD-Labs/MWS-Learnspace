import { render } from "@testing-library/svelte";
import { describe, expect, it } from "vitest";
import Badge from "#lib/components/ui/Badge.svelte";
import PageHeader from "#lib/components/ui/PageHeader.svelte";
import ScoreMeter from "#lib/components/ui/ScoreMeter.svelte";
import { BadgeTone } from "#lib/constants/ui.ts";

// The gold of the brand marks what was reached or is new, and the identity itself. Nothing else is gold.
describe("the gold accent", () => {
  it("gives a badge a gold dot only for the accent tone", () => {
    const accent = render(Badge, { label: "Achieved", tone: BadgeTone.ACCENT });
    expect(accent.getByText("Achieved")).toHaveClass("accent");
    accent.unmount();
    const warning = render(Badge, { label: "Draft", tone: BadgeTone.WARNING });
    expect(warning.getByText("Draft")).not.toHaveClass("accent");
  });

  it("keeps the text of an accent badge dark, so the gold is only its dot", () => {
    const style = Object.values(import.meta.glob("/src/lib/components/ui/Badge.svelte", { query: "?raw", import: "default", eager: true }) as Record<string, string>)[0]!;
    const accent = style.match(/\.accent \{([^}]*)\}/)![1]!;
    expect(accent).toContain("--badge-ink: var(--color-text)");
    expect(accent).toContain("--badge-dot: var(--color-secondary)");
    expect(accent).not.toContain("--badge-soft");
  });

  it("turns a full score gold and leaves a lower one burgundy", () => {
    const full = render(ScoreMeter, { value: 5, max: 5, label: "5 of 5", text: "5/5" });
    expect(full.getByRole("img")).toHaveClass("full");
    full.unmount();
    const lower = render(ScoreMeter, { value: 4, max: 5, label: "4 of 5", text: "4/5" });
    expect(lower.getByRole("img")).not.toHaveClass("full");
  });

  it("draws the short gold rule under every page title, hidden from screen readers", () => {
    const { container } = render(PageHeader, { title: "Students" });
    expect(container.querySelector(".rule")).toHaveAttribute("aria-hidden", "true");
  });
});
