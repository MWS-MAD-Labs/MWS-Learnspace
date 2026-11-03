import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import Select from "#lib/components/ui/Select.svelte";
import { SelectText } from "#lib/constants/copy.ts";
import { KeyboardKey } from "#lib/constants/ui.ts";
import { SelectAction, selectKeyAction } from "#lib/utils/select.ts";

const options = [
  { value: "math", label: "Math" },
  { value: "science", label: "Science" },
  { value: "art", label: "Art" },
];

const renderSelect = (props: Record<string, unknown> = {}) =>
  render(Select, { id: "subject", label: "Subject", options, ...props });

describe("selectKeyAction", () => {
  it.each([KeyboardKey.ARROW_DOWN, KeyboardKey.ENTER, KeyboardKey.SPACE])("opens on %s", (key) => {
    expect(selectKeyAction(key, false, 0, 3).action).toBe(SelectAction.OPEN);
  });

  it("ignores other keys while closed", () => {
    expect(selectKeyAction("a", false, 0, 3).action).toBe(SelectAction.NONE);
  });

  it("does nothing without options", () => {
    expect(selectKeyAction(KeyboardKey.ARROW_DOWN, false, 0, 0).action).toBe(SelectAction.NONE);
  });

  it("stays inside the list", () => {
    expect(selectKeyAction(KeyboardKey.ARROW_DOWN, true, 2, 3).index).toBe(2);
    expect(selectKeyAction(KeyboardKey.ARROW_UP, true, 0, 3).index).toBe(0);
  });

  it("jumps with Home and End", () => {
    expect(selectKeyAction(KeyboardKey.END, true, 0, 3).index).toBe(2);
    expect(selectKeyAction(KeyboardKey.HOME, true, 2, 3).index).toBe(0);
  });

  it("closes on Escape", () => {
    expect(selectKeyAction(KeyboardKey.ESCAPE, true, 1, 3).action).toBe(SelectAction.CLOSE);
  });
});

describe("Select", () => {
  it("shows the placeholder without a value", () => {
    renderSelect();
    expect(screen.getByRole("button", { name: /Subject/ })).toHaveTextContent(SelectText.PLACEHOLDER);
  });

  it("shows the selected label", () => {
    renderSelect({ value: "art" });
    expect(screen.getByRole("button", { name: /Subject/ })).toHaveTextContent("Art");
  });

  it("opens and chooses with the mouse", async () => {
    const onchange = vi.fn();
    renderSelect({ onchange });

    await userEvent.click(screen.getByRole("button", { name: /Subject/ }));
    await userEvent.click(screen.getByRole("option", { name: "Science" }));

    expect(onchange).toHaveBeenCalledWith("science");
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(screen.getByRole("button", { name: /Subject/ })).toHaveTextContent("Science");
  });

  it("chooses with the keyboard", async () => {
    const onchange = vi.fn();
    renderSelect({ onchange });

    screen.getByRole("button", { name: /Subject/ }).focus();
    await userEvent.keyboard("{ArrowDown}{ArrowDown}{Enter}");

    expect(onchange).toHaveBeenCalledWith("science");
  });

  it("closes on Escape without choosing", async () => {
    const onchange = vi.fn();
    renderSelect({ onchange });

    await userEvent.click(screen.getByRole("button", { name: /Subject/ }));
    await userEvent.keyboard("{Escape}");

    expect(screen.queryByRole("listbox")).toBeNull();
    expect(onchange).not.toHaveBeenCalled();
  });

  it("closes on a click outside", async () => {
    renderSelect();
    await userEvent.click(screen.getByRole("button", { name: /Subject/ }));
    await userEvent.click(document.body);
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("does not open when disabled", async () => {
    renderSelect({ disabled: true });
    await userEvent.click(screen.getByRole("button", { name: /Subject/ }));
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("shows the error text", () => {
    renderSelect({ error: "Subject is required" });
    expect(screen.getByText("Subject is required")).toBeInTheDocument();
  });
});
