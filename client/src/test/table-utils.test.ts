import { describe, expect, it } from "vitest";
import { SortDirection } from "#lib/constants/ui.ts";
import { filterRows, nextSort, paginate, sortRows } from "#lib/utils/table.ts";

type Row = { name: string; nis: string };
const rows: Row[] = [
  { name: "budi", nis: "2400010" },
  { name: "Alya", nis: "2400002" },
  { name: "Citra", nis: "" },
];
const texts = (row: Row) => [row.name, row.nis];
const value = (row: Row, key: string) => (key === "nis" ? row.nis : row.name);

describe("filterRows", () => {
  it("matches any text, ignoring case and outer spaces", () => {
    expect(filterRows(rows, "  ALY ", texts).map((row) => row.name)).toEqual(["Alya"]);
    expect(filterRows(rows, "240001", texts).map((row) => row.name)).toEqual(["budi"]);
  });

  it("keeps everything for an empty query", () => {
    expect(filterRows(rows, "   ", texts)).toHaveLength(3);
  });
});

describe("sortRows", () => {
  it("sorts ignoring case, both ways", () => {
    expect(sortRows(rows, { key: "name", direction: SortDirection.ASC }, value).map((row) => row.name)).toEqual(["Alya", "budi", "Citra"]);
    expect(sortRows(rows, { key: "name", direction: SortDirection.DESC }, value).map((row) => row.name)).toEqual(["Citra", "budi", "Alya"]);
  });

  it("keeps empty values last in both directions", () => {
    expect(sortRows(rows, { key: "nis", direction: SortDirection.ASC }, value).map((row) => row.nis)).toEqual(["2400002", "2400010", ""]);
    expect(sortRows(rows, { key: "nis", direction: SortDirection.DESC }, value).map((row) => row.nis)).toEqual(["2400010", "2400002", ""]);
  });

  it("compares numbers inside text naturally", () => {
    const grades = [{ name: "Grade 10", nis: "" }, { name: "Grade 2", nis: "" }];
    expect(sortRows(grades, { key: "name", direction: SortDirection.ASC }, value).map((row) => row.name)).toEqual(["Grade 2", "Grade 10"]);
  });

  it("leaves the order alone without a sort", () => {
    expect(sortRows(rows, null, value)).toEqual(rows);
  });
});

describe("nextSort", () => {
  it("starts a new column ascending and flips the same column", () => {
    expect(nextSort(null, "name")).toEqual({ key: "name", direction: SortDirection.ASC });
    expect(nextSort({ key: "name", direction: SortDirection.ASC }, "name")).toEqual({ key: "name", direction: SortDirection.DESC });
    expect(nextSort({ key: "name", direction: SortDirection.DESC }, "name")).toEqual({ key: "name", direction: SortDirection.ASC });
    expect(nextSort({ key: "name", direction: SortDirection.DESC }, "nis")).toEqual({ key: "nis", direction: SortDirection.ASC });
  });
});

describe("paginate", () => {
  const many = Array.from({ length: 30 }, (_, index) => index + 1);

  it("cuts a page and reports the range", () => {
    expect(paginate(many, 2, 25)).toEqual({ rows: [26, 27, 28, 29, 30], page: 2, totalPages: 2, total: 30, start: 26, end: 30 });
  });

  it("clamps a page past the end and below one", () => {
    expect(paginate(many, 9, 25).page).toBe(2);
    expect(paginate(many, 0, 25).page).toBe(1);
  });

  it("reports an empty list as one empty page", () => {
    expect(paginate([], 1, 25)).toEqual({ rows: [], page: 1, totalPages: 1, total: 0, start: 0, end: 0 });
  });
});
