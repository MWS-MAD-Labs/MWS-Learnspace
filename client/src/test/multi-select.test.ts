import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import MultiSelect from "#lib/components/ui/MultiSelect.svelte";
import { multiSummary } from "#lib/utils/multi-select-state.svelte.ts";

const OPTIONS = [
  { value: "a", label: "Ana" },
  { value: "b", label: "Budi" },
  { value: "c", label: "Citra" },
];

const setup = (props: Record<string, unknown> = {}) => {
  const onchange = vi.fn();
  render(MultiSelect, { id: "owners", label: "Teachers", options: OPTIONS, placeholder: "Select Teachers", manyLabel: "Teachers", onchange, ...props });
  return { onchange, trigger: () => screen.getByRole("button", { name: /Teachers/ }) };
};

describe("multiSummary", () => {
  it("says the placeholder, the one name, or the count", () => {
    expect(multiSummary(OPTIONS, [], "None", "Teachers")).toBe("None");
    expect(multiSummary(OPTIONS, ["b"], "None", "Teachers")).toBe("Budi");
    expect(multiSummary(OPTIONS, ["a", "c"], "None", "Teachers")).toBe("2 Teachers");
  });
});

describe("MultiSelect", () => {
  it("shows what is picked in the trigger, not as chips", () => {
    const { trigger } = setup({ values: ["b"] });
    expect(trigger()).toHaveTextContent("Budi");
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("opens a list of options, each ticked or not", async () => {
    const { trigger } = setup({ values: ["a"] });
    await userEvent.click(trigger());

    const options = within(screen.getByRole("listbox")).getAllByRole("option");
    expect(options.map((option) => [option.textContent?.trim(), option.getAttribute("aria-selected")])).toEqual([["Ana", "true"], ["Budi", "false"], ["Citra", "false"]]);
    expect(screen.getByRole("listbox")).toHaveAttribute("aria-multiselectable", "true");
  });

  it("reports the picked values in the order of the options, and stays open", async () => {
    const { trigger, onchange } = setup({ values: ["c"] });
    await userEvent.click(trigger());

    await userEvent.click(screen.getByRole("option", { name: "Ana" }));

    expect(onchange).toHaveBeenCalledWith(["a", "c"]);
    expect(screen.getByRole("listbox")).toBeInTheDocument();
  });

  it("unticks an option that is picked", async () => {
    const { trigger, onchange } = setup({ values: ["a", "b"] });
    await userEvent.click(trigger());

    await userEvent.click(screen.getByRole("option", { name: "Ana" }));

    expect(onchange).toHaveBeenCalledWith(["b"]);
  });

  it("locks the options that are not picked once the maximum is reached, but still unticks", async () => {
    const { trigger, onchange } = setup({ values: ["a", "b"], max: 2 });
    await userEvent.click(trigger());

    expect(screen.getByRole("option", { name: "Citra" })).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(screen.getByRole("option", { name: "Citra" }));
    expect(onchange).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("option", { name: "Ana" }));
    expect(onchange).toHaveBeenCalledWith(["b"]);
  });

  it("works from the keyboard and closes with Escape", async () => {
    const { trigger, onchange } = setup();
    trigger().focus();

    await userEvent.keyboard("{ArrowDown}");
    expect(screen.getByRole("listbox")).toBeInTheDocument();
    await userEvent.keyboard("{ArrowDown}{Enter}");
    expect(onchange).toHaveBeenCalledWith(["b"]);
    expect(screen.getByRole("listbox")).toBeInTheDocument();

    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("closes when someone clicks elsewhere", async () => {
    const { trigger } = setup();
    await userEvent.click(trigger());

    await userEvent.click(document.body);

    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("does not open when disabled", async () => {
    const { trigger } = setup({ disabled: true });
    await userEvent.click(trigger());
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("shows an error under the field", () => {
    setup({ error: "Pick someone" });
    expect(screen.getByText("Pick someone")).toBeInTheDocument();
  });
});
