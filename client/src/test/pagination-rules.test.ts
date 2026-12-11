import { describe, expect, it } from "vitest";

const sources = import.meta.glob("/src/**/*.svelte", { query: "?raw", import: "default", eager: true }) as Record<string, string>;

// A table that pages shows its Pagination in its footer, inside the table frame, never below it.
export function paginationOutsideTable(files: Record<string, string>): string[] {
  return Object.entries(files).flatMap(([path, source]) => (/<\/(Table|AttendanceTable)>\s*(\{#if[^}]*\}\s*)?<Pagination\b/.test(source) ? [path] : []));
}

describe("pagination rules", () => {
  it("puts every table's pagination in its footer", () => {
    expect(paginationOutsideTable(sources)).toEqual([]);
  });

  it("catches a pagination placed under a table", () => {
    expect(paginationOutsideTable({ "/src/demo.svelte": "<Table {rows}></Table>\n{#if paged}\n  <Pagination {slice} />\n{/if}" })).toEqual(["/src/demo.svelte"]);
  });
});
