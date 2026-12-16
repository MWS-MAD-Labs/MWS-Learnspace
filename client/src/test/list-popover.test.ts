import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import ListPopover from "#lib/components/ui/ListPopover.svelte";
import { listPopovers } from "#lib/stores/list-popover.svelte.ts";

const items = [
  { label: "Mathematics", hint: "Teaches this subject" },
  { label: "Homeroom", hint: "Takes attendance and leads the class" },
];
const props = (id = "demo", label = "2 Assignments") => ({ id, label, dialogLabel: "Assignments in this class", groups: [{ items }] });
const items2 = () => within(screen.getByRole("dialog")).getAllByRole("listitem").map((item) => item.textContent?.replace(/\s+/g, " ").trim());

describe("ListPopover", () => {
  afterEach(() => {
    listPopovers.openId = null;
  });

  it("shows only the count, as a button that says it opens a dialog, with nothing open", () => {
    render(ListPopover, props());

    const button = screen.getByRole("button", { name: "2 Assignments" });
    expect(button).toHaveAttribute("aria-haspopup", "dialog");
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(button.querySelector("svg")).toBeNull();
  });

  it("opens a list with each item in bold and its explanation under it", async () => {
    render(ListPopover, props());

    await userEvent.click(screen.getByRole("button", { name: "2 Assignments" }));

    expect(screen.getByRole("button", { name: "2 Assignments" })).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("dialog", { name: "Assignments in this class" })).toBeInTheDocument();
    expect(items2()).toEqual(["Mathematics Teaches this subject", "Homeroom Takes attendance and leads the class"]);
    const first = within(screen.getByRole("dialog")).getAllByRole("listitem")[0]!;
    expect(first.firstElementChild).toHaveTextContent("Mathematics");
    expect(first.lastElementChild).toHaveTextContent("Teaches this subject");
  });

  it("shows an item without an explanation as just its name", async () => {
    render(ListPopover, { ...props(), groups: [{ items: [{ label: "Grade 2" }] }] });

    await userEvent.click(screen.getByRole("button", { name: "2 Assignments" }));

    const [item] = within(screen.getByRole("dialog")).getAllByRole("listitem");
    expect(item!.children).toHaveLength(1);
  });

  it("names a group with the number of items in it", async () => {
    render(ListPopover, { ...props(), groups: [{ title: "Subjects", items }, { title: "Roles", items: [{ label: "Homeroom" }] }] });

    await userEvent.click(screen.getByRole("button", { name: "2 Assignments" }));

    expect(within(screen.getByRole("dialog")).getByText(/^Subjects/)).toHaveTextContent("Subjects 2");
    expect(within(screen.getByRole("dialog")).getByText(/^Roles/)).toHaveTextContent("Roles 1");
  });

  it("closes when the count is pressed again", async () => {
    render(ListPopover, props());
    const button = screen.getByRole("button", { name: "2 Assignments" });

    await userEvent.click(button);
    await userEvent.click(button);

    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("closes with Escape and gives the focus back to the count", async () => {
    render(ListPopover, props());
    const button = screen.getByRole("button", { name: "2 Assignments" });
    await userEvent.click(button);
    // Focus has moved off the count, as when someone clicked inside the list.
    (document.activeElement as HTMLElement).blur();
    expect(button).not.toHaveFocus();

    await userEvent.keyboard("{Escape}");

    expect(screen.queryByRole("dialog")).toBeNull();
    await vi_waitForFocus(button);
  });

  it("closes when something else is pressed, and stays open when the list itself is", async () => {
    render(ListPopover, { ...props(), groups: [{ items }] });
    await userEvent.click(screen.getByRole("button", { name: "2 Assignments" }));

    await userEvent.click(within(screen.getByRole("dialog")).getByText("Mathematics"));
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    await userEvent.click(document.body);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("keeps one list open at a time", async () => {
    render(ListPopover, props("first", "2 Assignments"));
    render(ListPopover, { ...props("second", "1 Assignment"), groups: [{ items: [{ label: "Support", hint: "Supports students of this class" }] }] });

    await userEvent.click(screen.getByRole("button", { name: "2 Assignments" }));
    await userEvent.click(screen.getByRole("button", { name: "1 Assignment" }));

    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    expect(items2()).toEqual(["Support Supports students of this class"]);
    expect(screen.getByRole("button", { name: "2 Assignments" })).toHaveAttribute("aria-expanded", "false");
  });

  it("lists two items of the same name, such as one subject in two classes", async () => {
    render(ListPopover, { id: "same", label: "2 Subjects", dialogLabel: "Subjects", groups: [{ items: [{ label: "Science", hint: "Grade 1A" }, { label: "Science", hint: "Grade 1B" }] }] });

    await userEvent.click(screen.getByRole("button", { name: "2 Subjects" }));

    expect(items2()).toEqual(["Science Grade 1A", "Science Grade 1B"]);
  });
});

async function vi_waitForFocus(element: HTMLElement) {
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(element).toHaveFocus();
}
