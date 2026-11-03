import { afterEach, describe, expect, it } from "vitest";
import { NavSectionId } from "#lib/constants/navigation.ts";
import { KeyboardKey } from "#lib/constants/ui.ts";
import { layout } from "#lib/stores/layout.svelte.ts";

const key = (value: string) => new KeyboardEvent("keydown", { key: value });

describe("layout store", () => {
  afterEach(() => {
    layout.closeMenu();
  });

  it("opens, closes and toggles the menu", () => {
    layout.openMenu();
    expect(layout.menuOpen).toBe(true);
    layout.toggleMenu();
    expect(layout.menuOpen).toBe(false);
    layout.toggleMenu();
    expect(layout.menuOpen).toBe(true);
    layout.closeMenu();
    expect(layout.menuOpen).toBe(false);
  });

  it("closes on Escape only", () => {
    layout.openMenu();
    layout.onKeydown(key("a"));
    expect(layout.menuOpen).toBe(true);
    layout.onKeydown(key(KeyboardKey.ESCAPE));
    expect(layout.menuOpen).toBe(false);
  });

  it("closes after moving to another page, not on the first visit", () => {
    layout.onNavigate("/start");
    layout.openMenu();
    layout.onNavigate("/start");
    expect(layout.menuOpen).toBe(true);
    layout.onNavigate("/journeys");
    expect(layout.menuOpen).toBe(false);
  });
});

describe("layout sections", () => {
  afterEach(() => {
    layout.collapsed = [];
  });

  it("collapses and opens a section", () => {
    expect(layout.isCollapsed(NavSectionId.LEARNING)).toBe(false);
    layout.toggleSection(NavSectionId.LEARNING);
    expect(layout.isCollapsed(NavSectionId.LEARNING)).toBe(true);
    expect(layout.isCollapsed(NavSectionId.MAIN)).toBe(false);
    layout.toggleSection(NavSectionId.LEARNING);
    expect(layout.isCollapsed(NavSectionId.LEARNING)).toBe(false);
  });
});
