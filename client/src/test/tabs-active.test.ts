import { describe, expect, it } from "vitest";
import { activeTabHref } from "#lib/utils/tabs.ts";

const tabs = [{ href: "/classes/c1" }, { href: "/classes/c1/teachers" }, { href: "/classes/c1/interventions" }, { href: "/classes/c1/recap" }];

describe("the active tab", () => {
  it("is the tab whose address is the page", () => {
    expect(activeTabHref(tabs, "/classes/c1")).toBe("/classes/c1");
    expect(activeTabHref(tabs, "/classes/c1/recap")).toBe("/classes/c1/recap");
  });

  it("stays on the tab for a page inside it, and the first tab does not claim it", () => {
    expect(activeTabHref(tabs, "/classes/c1/interventions/new")).toBe("/classes/c1/interventions");
  });

  it("does not match an address that only starts with the same letters", () => {
    expect(activeTabHref(tabs, "/classes/c10")).toBeUndefined();
    expect(activeTabHref(tabs, "/classes/c1/interventionsx")).toBe("/classes/c1");
  });

  it("is none for a page outside every tab, or when there are no tabs", () => {
    expect(activeTabHref(tabs, "/directory")).toBeUndefined();
    expect(activeTabHref([], "/classes/c1")).toBeUndefined();
  });
});
