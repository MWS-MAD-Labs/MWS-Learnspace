import { render, screen, within } from "@testing-library/svelte";
import { createRawSnippet } from "svelte";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import Table from "#lib/components/ui/Table.svelte";
import { SortDirection, TableAlignment, type TableColumn } from "#lib/constants/ui.ts";

type Row = { id: string; name: string };

const columns: TableColumn[] = [
  { key: "number", label: "No." },
  { key: "name", label: "Name" },
];
const rows: Row[] = [
  { id: "1", name: "Alya" },
  { id: "2", name: "Budi" },
];

const cell = createRawSnippet((row: () => Row, column: () => TableColumn, index: () => number) => ({
  render: () => `<span>${column().key === "number" ? index() + 1 : row().name}</span>`,
}));

const renderTable = () => render(Table<Row>, { columns, rows, rowKey: (row: Row) => row.id, caption: "Students", cell });

describe("Table", () => {
  it("renders a table with a caption and column headers", () => {
    renderTable();

    const table = screen.getByRole("table", { name: "Students" });
    expect(within(table).getAllByRole("columnheader").map((header) => header.textContent)).toEqual(["No.", "Name"]);
  });

  it("renders one row per item through the cell snippet", () => {
    renderTable();

    const bodyRows = screen.getAllByRole("row").slice(1);
    expect(bodyRows.map((row) => within(row).getAllByRole("cell").map((cellNode) => cellNode.textContent))).toEqual([
      ["1", "Alya"],
      ["2", "Budi"],
    ]);
  });

  it("applies an optional row class", () => {
    render(Table<Row>, {
      columns,
      rows,
      rowKey: (row: Row) => row.id,
      caption: "Students",
      cell,
      rowClass: (row: Row) => (row.id === "1" ? "needs-attendance" : undefined),
    });

    expect(screen.getAllByRole("row")[1]).toHaveClass("needs-attendance");
  });

  it("labels every cell with its column for the mobile layout", () => {
    renderTable();
    expect(screen.getAllByRole("cell").map((cellNode) => cellNode.dataset.label)).toEqual(["No.", "Name", "No.", "Name"]);
  });

  it("aligns a column through reusable metadata", () => {
    render(Table<Row>, {
      columns: [{ ...columns[0]!, align: TableAlignment.CENTER }, columns[1]!],
      rows,
      rowKey: (row: Row) => row.id,
      caption: "Students",
      cell,
    });

    expect(screen.getAllByRole("columnheader")[0]).toHaveClass("align-center");
    expect(screen.getAllByRole("cell")[0]).toHaveClass("align-center");
  });

  it("makes sortable columns buttons and marks the sorted one", async () => {
    const onsort = vi.fn();
    const sortable: TableColumn[] = [columns[0]!, { ...columns[1]!, sortable: true }];
    render(Table<Row>, {
      columns: sortable,
      rows,
      rowKey: (row: Row) => row.id,
      caption: "Students",
      cell,
      sort: { key: "name", direction: SortDirection.DESC },
      onsort,
    });

    const [plain, name] = screen.getAllByRole("columnheader");
    expect(plain).not.toHaveAttribute("aria-sort");
    expect(name).toHaveAttribute("aria-sort", "descending");
    await userEvent.click(within(name!).getByRole("button", { name: /Name/ }));

    expect(onsort).toHaveBeenCalledWith("name");
  });
});
