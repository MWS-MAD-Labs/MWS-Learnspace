import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import SearchInput from "#lib/components/ui/SearchInput.svelte";

it("clears once and restores focus", async () => {
  const oninput = vi.fn();
  render(SearchInput, {
    id: "search",
    label: "Search classes",
    placeholder: "Search Classes",
    value: "Grade",
    maxlength: 100,
    clearLabel: "Clear Search",
    oninput,
  });

  const search = screen.getByRole("searchbox", { name: "Search classes" });
  const clear = screen.getByRole("button", { name: "Clear Search" });
  expect(screen.getAllByRole("button")).toHaveLength(1);
  await userEvent.click(clear);

  expect(oninput).toHaveBeenCalledWith("");
  expect(search).toHaveFocus();
});

it("can show its label and submit through the search icon", async () => {
  const onsubmit = vi.fn();
  render(SearchInput, {
    id: "audit-search",
    label: "Search audit log",
    placeholder: "Search",
    maxlength: 100,
    clearLabel: "Clear Search",
    submitLabel: "Search Audit Log",
    hideLabel: false,
    oninput: vi.fn(),
    onsubmit,
  });

  expect(screen.getByText("Search audit log")).not.toHaveClass("hidden");
  await userEvent.click(screen.getByRole("button", { name: "Search Audit Log" }));
  expect(onsubmit).toHaveBeenCalledOnce();
});
