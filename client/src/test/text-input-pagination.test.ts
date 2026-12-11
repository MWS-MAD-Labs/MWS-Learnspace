import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import paginationSource from "#lib/components/ui/Pagination.svelte?raw";
import Pagination from "#lib/components/ui/Pagination.svelte";
import TextInput from "#lib/components/ui/TextInput.svelte";
import { PaginationText } from "#lib/constants/copy.ts";
import { InputType, PageSize } from "#lib/constants/ui.ts";

describe("TextInput", () => {
  it("labels the field, limits its length and reports input", async () => {
    const oninput = vi.fn();
    render(TextInput, { id: "q", label: "Search", type: InputType.SEARCH, maxlength: 5, oninput });

    const input = screen.getByRole("searchbox", { name: "Search" });
    expect(input).toHaveAttribute("maxlength", "5");
    await userEvent.type(input, "abcdefg");

    expect(input).toHaveValue("abcde");
    expect(oninput).toHaveBeenLastCalledWith("abcde");
  });

  it("keeps a hidden label for screen readers", () => {
    render(TextInput, { id: "q", label: "Search", maxlength: 10, hideLabel: true });
    expect(screen.getByRole("textbox", { name: "Search" })).toBeInTheDocument();
  });

  it("shows an error tied to the field", () => {
    render(TextInput, { id: "q", label: "Name", maxlength: 10, error: "Too long" });

    expect(screen.getByRole("textbox")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("textbox")).toHaveAccessibleDescription("Too long");
  });
});

describe("Pagination", () => {
  const slice = { page: 1, totalPages: 2, total: 30, start: 1, end: 25 };

  it("shows the range and moves between pages", async () => {
    const onpage = vi.fn();
    render(Pagination, { id: "p", slice, pageSize: PageSize.SMALL, onpage, onpagesize: vi.fn() });

    expect(screen.getByText(`1 ${PaginationText.TO} 25 ${PaginationText.OF} 30`)).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: PaginationText.NAVIGATION })).toBeInTheDocument();
    expect(screen.getByText(PaginationText.PAGE_SIZE)).toHaveClass("hidden");
    expect(screen.getByRole("button", { name: new RegExp(PaginationText.PAGE_SIZE) })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: PaginationText.PREVIOUS })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: PaginationText.NEXT }));

    expect(onpage).toHaveBeenCalledWith(2);
  });

  it("changes the page size", async () => {
    const onpagesize = vi.fn();
    render(Pagination, { id: "p", slice, pageSize: PageSize.SMALL, onpage: vi.fn(), onpagesize });

    await userEvent.click(screen.getByRole("button", { name: new RegExp(PaginationText.PAGE_SIZE) }));
    await userEvent.click(screen.getByRole("option", { name: PageSize.MEDIUM }));

    expect(onpagesize).toHaveBeenCalledWith(PageSize.MEDIUM);
  });

  it("shows the page sizes as numbers only, with full size Previous and Next, as on the Audit Log mockup", async () => {
    render(Pagination, { id: "p", slice, pageSize: PageSize.SMALL, onpage: vi.fn(), onpagesize: vi.fn() });

    expect(screen.getByRole("button", { name: new RegExp(PaginationText.PAGE_SIZE) })).toHaveTextContent(new RegExp(`^${PageSize.SMALL}$`));
    expect(screen.getByRole("button", { name: PaginationText.NEXT })).not.toHaveClass("compact");
    await userEvent.click(screen.getByRole("button", { name: new RegExp(PaginationText.PAGE_SIZE) }));
    expect(screen.getAllByRole("option").map((option) => option.textContent?.trim())).toEqual(Object.values(PageSize));
  });

  it("keeps the page-size select inside its slot instead of overlapping the arrows", () => {
    expect(paginationSource).toContain(".size :global(.trigger)");
    expect(paginationSource).toMatch(/\.size :global\(\.trigger\)\s*\{[^}]*width:\s*100%;[^}]*min-width:\s*0;/s);
    expect(paginationSource).toMatch(/\.steps\s*\{[^}]*flex-shrink:\s*0;/s);
  });
});
