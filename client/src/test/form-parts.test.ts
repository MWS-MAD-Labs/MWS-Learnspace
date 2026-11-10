import { fireEvent, render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { createRawSnippet } from "svelte";
import { describe, expect, it, vi } from "vitest";
import Dialog from "#lib/components/ui/Dialog.svelte";
import Select from "#lib/components/ui/Select.svelte";
import Table from "#lib/components/ui/Table.svelte";
import Textarea from "#lib/components/ui/Textarea.svelte";
import TextInput from "#lib/components/ui/TextInput.svelte";
import type { TableColumn } from "#lib/constants/ui.ts";

const snippet = (html: string) => createRawSnippet(() => ({ render: () => html }));

describe("TextInput character counter", () => {
  it("shows used and allowed characters and ties them to the field", async () => {
    render(TextInput, { id: "q", label: "Notes", maxlength: 10, showCount: true });

    expect(screen.getByText("0/10")).toBeInTheDocument();
    await userEvent.type(screen.getByRole("textbox", { name: "Notes" }), "abc");

    expect(screen.getByText("3/10")).toBeInTheDocument();
    expect(screen.getByRole("textbox")).toHaveAccessibleDescription("3/10");
  });

  it("shows no counter unless asked", () => {
    render(TextInput, { id: "q", label: "Notes", maxlength: 10 });
    expect(screen.queryByText("0/10")).toBeNull();
  });

  it("describes the field with both the counter and the error", () => {
    render(TextInput, { id: "q", label: "Notes", maxlength: 10, showCount: true, error: "Required" });
    expect(screen.getByRole("textbox")).toHaveAccessibleDescription("0/10 Required");
  });
});

describe("Textarea", () => {
  it("is a labelled field with a limit and a counter", async () => {
    const oninput = vi.fn();
    render(Textarea, { id: "reason", label: "Reason", maxlength: 6, oninput });

    const field = screen.getByRole("textbox", { name: "Reason" });
    expect(field).toHaveAttribute("maxlength", "6");
    expect(screen.getByText("0/6")).toBeInTheDocument();
    await userEvent.type(field, "abcdefgh");

    expect(field).toHaveValue("abcdef");
    expect(screen.getByText("6/6")).toBeInTheDocument();
    expect(oninput).toHaveBeenLastCalledWith("abcdef");
  });

  it("ties its error to the field", () => {
    render(Textarea, { id: "reason", label: "Reason", maxlength: 6, error: "A reason is required" });

    expect(screen.getByRole("textbox")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("textbox")).toHaveAccessibleDescription("0/6 A reason is required");
  });

  it("can be disabled", () => {
    render(Textarea, { id: "reason", label: "Reason", maxlength: 6, disabled: true });
    expect(screen.getByRole("textbox")).toBeDisabled();
  });
});

describe("Dialog", () => {
  const render_ = (props: Record<string, unknown> = {}) =>
    render(Dialog, { id: "demo", title: "Demo Title", open: true, onclose: vi.fn(), children: snippet("<p>Body text</p>"), footer: snippet("<button>Footer Action</button>"), ...props });

  it("shows its title, body and footer as a labelled dialog while open", () => {
    render_();

    expect(screen.getByRole("dialog", { name: "Demo Title" })).toBeInTheDocument();
    expect(screen.getByText("Body text")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Footer Action" })).toBeInTheDocument();
  });

  it("shows nothing while closed", () => {
    const { container } = render_({ open: false });

    expect(container.querySelector("dialog")?.open).toBe(false);
    expect(screen.queryByText("Body text")).toBeNull();
  });

  it("asks to close on Escape and on a click on the backdrop, but not inside", async () => {
    const onclose = vi.fn();
    render_({ onclose });
    const dialog = screen.getByRole("dialog");

    await userEvent.click(screen.getByText("Body text"));
    expect(onclose).not.toHaveBeenCalled();

    await fireEvent(dialog, new Event("cancel", { cancelable: true }));
    expect(onclose).toHaveBeenCalledTimes(1);

    await fireEvent.click(dialog, { clientX: -5, clientY: -5 });
    expect(onclose).toHaveBeenCalledTimes(2);
  });

  it("does not close on a click in the padding of the dialog", async () => {
    const onclose = vi.fn();
    render_({ onclose });
    const dialog = screen.getByRole("dialog");
    vi.spyOn(dialog, "getBoundingClientRect").mockReturnValue({ left: 100, right: 500, top: 50, bottom: 400 } as DOMRect);

    await fireEvent.click(dialog, { clientX: 300, clientY: 395 });
    expect(onclose).not.toHaveBeenCalled();

    await fireEvent.click(dialog, { clientX: 300, clientY: 450 });
    expect(onclose).toHaveBeenCalledTimes(1);
  });

  it("does not need a footer", () => {
    render_({ footer: undefined });
    expect(screen.queryByRole("button", { name: "Footer Action" })).toBeNull();
  });
});

describe("Table on small screens", () => {
  type Row = { id: string };
  const columns: TableColumn[] = [{ key: "id", label: "Id" }];
  const cell = createRawSnippet((row: () => Row) => ({ render: () => `<span>${row().id}</span>` }));
  const table = (stackOnMobile?: boolean) => {
    const { container } = render(Table<Row>, { columns, rows: [{ id: "1" }], rowKey: (row: Row) => row.id, caption: "Rows", cell, stackOnMobile });
    return container.querySelector("table")!;
  };

  it("turns rows into cards by default", () => {
    expect(table().classList.contains("stack")).toBe(true);
  });

  it("scrolls sideways instead when asked, for wide tables", () => {
    expect(table(false).classList.contains("stack")).toBe(false);
  });
});

describe("Select with a hidden label", () => {
  const options = [{ value: "a", label: "Alpha" }];

  it("keeps the label for screen readers only", () => {
    render(Select, { id: "s", label: "Status: Ana", options, hideLabel: true });

    expect(screen.getByRole("button", { name: /Status: Ana/ })).toBeInTheDocument();
    expect(screen.getByText("Status: Ana").classList.contains("hidden")).toBe(true);
  });

  it("shows the label by default", () => {
    render(Select, { id: "s", label: "Status", options });
    expect(screen.getByText("Status").classList.contains("hidden")).toBe(false);
  });
});
