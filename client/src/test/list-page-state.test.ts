import { describe, expect, it } from "vitest";
import { PageSize } from "#lib/constants/ui.ts";
import { ListPageState } from "#lib/stores/list-page.svelte.ts";

describe("which page of a list in the browser is shown", () => {
  it("opens on the last page for a list that grows at the end, and on the first for one that grows at the top", () => {
    expect(new ListPageState(true).at(25)).toBe(3);
    expect(new ListPageState(false).at(25)).toBe(1);
    expect(new ListPageState(true).at(0)).toBe(1);
    expect(new ListPageState(true).at(10)).toBe(1);
    expect(new ListPageState(true).at(11)).toBe(2);
  });

  it("shows the page that was chosen, and a page that is gone when the list gets shorter falls back to the last", () => {
    const paging = new ListPageState(false);
    paging.go(3);

    expect(paging.at(25)).toBe(3);
    expect(paging.at(12)).toBe(2);
    expect(paging.at(0)).toBe(1);
  });

  it("counts the rows of a page as a number, and opens again on its own page when the size changes", () => {
    const paging = new ListPageState(true);
    expect(paging.perPage).toBe(10);
    paging.go(1);
    paging.setSize(PageSize.MEDIUM);

    expect(paging.perPage).toBe(30);
    expect(paging.at(65)).toBe(3);
  });
});
