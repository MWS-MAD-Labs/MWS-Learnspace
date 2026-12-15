import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { createRawSnippet } from "svelte";
import { describe, expect, it, vi } from "vitest";
import NarrativeSectionList from "#lib/components/class-narrative/NarrativeSectionList.svelte";
import type { NarrativeSection } from "#lib/utils/class-narrative-sections.ts";

const row = (key: string, extra: Partial<NarrativeSection> = {}): NarrativeSection => ({ key, label: key, own: true, done: false, started: false, writer: "", group: "Math", ...extra });

describe("the list of sections of a Mid Semester or Semester narrative", () => {
  it("opens and closes the levels of a subject from its Subject Summary, and keeps the Excellence group with its Add while it has no event", async () => {
    const ontoggle = vi.fn();
    const onpick = vi.fn();
    const action = createRawSnippet(() => ({ render: () => `<button type="button">Add</button>` }));
    const sections = [row("m", { label: "Subject Summary", children: 3 }), row("edits", { label: "Student Edits", group: "For One Student" })];
    render(NarrativeSectionList, { sections, active: "m", onpick, expanded: new Set<string>(), ontoggle, extra: { group: "Excellence", empty: "No events yet", before: "For One Student", action } });
    const user = userEvent.setup();
    const toggle = screen.getByRole("button", { name: "Show Levels" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    await user.click(toggle);
    expect(ontoggle).toHaveBeenCalledWith("m");
    expect(onpick).not.toHaveBeenCalled();
    const items = screen.getAllByRole("listitem").map((item) => item.textContent?.trim().replace(/\s+/g, " "));
    expect(items.indexOf("Excellence Add")).toBeLessThan(items.indexOf("For One Student"));
    expect(screen.getByText("No events yet")).toBeInTheDocument();
  });

  it("says the levels are shown while one of them is listed", () => {
    render(NarrativeSectionList, { sections: [row("m", { children: 1 }), row("m:1", { parent: "m" })], active: "m:1", onpick: () => undefined, expanded: new Set<string>(), ontoggle: () => undefined });
    expect(screen.getByRole("button", { name: "Hide Levels" })).toHaveAttribute("aria-expanded", "true");
  });
});
