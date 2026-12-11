import { afterEach, describe, expect, it } from "vitest";
import { KeyboardKey, StorageKey } from "#lib/constants/ui.ts";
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

describe("sidebar fold", () => {
  afterEach(() => {
    localStorage.clear();
    layout.sidebarCollapsed = false;
    layout.desktop = true;
  });

  it("folds and opens the sidebar and remembers the choice", () => {
    layout.toggleSidebar();
    expect(layout.sidebarCollapsed).toBe(true);
    expect(localStorage.getItem(StorageKey.SIDEBAR_COLLAPSED)).toBe("true");

    layout.sidebarCollapsed = false;
    layout.restoreSidebar();
    expect(layout.sidebarCollapsed).toBe(true);

    layout.toggleSidebar();
    layout.restoreSidebar();
    expect(layout.sidebarCollapsed).toBe(false);
  });

  it("shows the rail on desktop only", () => {
    layout.sidebarCollapsed = true;
    expect(layout.railShown).toBe(true);
    layout.desktop = false;
    expect(layout.railShown).toBe(false);
  });
});
