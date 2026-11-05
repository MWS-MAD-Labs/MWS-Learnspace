import { describe, expect, it } from "vitest";

// docs/rules.md: a table cell holds one value. Several structured values (a name and what it means) are not joined
// with commas: the cell shows a count that opens a ListPopover, as Application Access does in Central.
const sources = import.meta.glob("/src/**/*.svelte", { query: "?raw", import: "default", eager: true }) as Record<string, string>;

const usesTable = (source: string) => /<Table[\s>]/.test(source);
const JOINED = /\.join\(\s*["'`][^"'`]*[,;|][^"'`]*["'`]\s*\)/;

export const joinedCells = (files: Record<string, string>) =>
  Object.entries(files)
    .filter(([, source]) => usesTable(source) && JOINED.test(source))
    .map(([path]) => path);

describe("table cells", () => {
  it("finds the components that draw a table", () => {
    expect(Object.values(sources).filter(usesTable).length).toBeGreaterThan(5);
  });

  it("never join several values with a separator, in any component that draws a table", () => {
    expect(joinedCells(sources)).toEqual([]);
  });

  describe("the check itself", () => {
    it.each([
      ['<Table rows={rows}>{row.duties.join(", ")}</Table>', true],
      ["<Table\n  rows={rows}\n>{names.join('; ')}</Table>", true],
      ["<Table rows={rows}>{row.name}</Table>", false],
      ['<p>{names.join(", ")}</p>', false],
      ['<Table rows={rows}>{ids.join(" ")}</Table>', false],
    ])("%s", (source, flagged) => {
      expect(joinedCells({ "/src/Demo.svelte": source })).toEqual(flagged ? ["/src/Demo.svelte"] : []);
    });
  });
});
