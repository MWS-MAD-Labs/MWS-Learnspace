import { render, screen } from "@testing-library/svelte";
import { createRawSnippet } from "svelte";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import ClassCard from "#lib/components/classes/ClassCard.svelte";
import Badge from "#lib/components/ui/Badge.svelte";
import EmptyState from "#lib/components/ui/EmptyState.svelte";
import ErrorState from "#lib/components/ui/ErrorState.svelte";
import InlineLoader from "#lib/components/ui/InlineLoader.svelte";
import AddButton from "#lib/components/ui/AddButton.svelte";
import FilterBar from "#lib/components/ui/FilterBar.svelte";
import PageHeader from "#lib/components/ui/PageHeader.svelte";
import Section from "#lib/components/ui/Section.svelte";
import StatRow from "#lib/components/ui/StatRow.svelte";
import DetailList from "#lib/components/ui/DetailList.svelte";
import DetailItem from "#lib/components/ui/DetailItem.svelte";
import PeriodStepper from "#lib/components/ui/PeriodStepper.svelte";
import StickyBar from "#lib/components/ui/StickyBar.svelte";
import SplitPane from "#lib/components/ui/SplitPane.svelte";
import ListDetail from "#lib/components/ui/ListDetail.svelte";
import ListDetailItem from "#lib/components/ui/ListDetailItem.svelte";
import Dialog from "#lib/components/ui/Dialog.svelte";
import { BadgeTone, EmptyStateVariant } from "#lib/constants/ui.ts";

const snippet = (html: string) => createRawSnippet(() => ({ render: () => html }));

describe("EmptyState", () => {
  it("shows the title, message and action", () => {
    render(EmptyState, { title: "Nothing here", message: "Add one first.", action: snippet("<button>Add</button>") });

    expect(screen.getByText("Nothing here")).toBeInTheDocument();
    expect(screen.getByText("Add one first.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add" })).toBeInTheDocument();
  });

  it("leaves out the message when there is none", () => {
    const { container } = render(EmptyState, { title: "Nothing here" });
    expect(container.querySelector(".message")).toBeNull();
  });

  it("shows contextual filter and success treatments", () => {
    const filter = render(EmptyState, { title: "No matches", variant: EmptyStateVariant.FILTER });
    expect(filter.container.querySelector(".filter .icon")).not.toBeNull();
    filter.unmount();

    const success = render(EmptyState, { title: "All done", variant: EmptyStateVariant.SUCCESS });
    expect(success.container.querySelector(".success .icon")).not.toBeNull();
    success.unmount();

    const schedule = render(EmptyState, { title: "No schedule", variant: EmptyStateVariant.SCHEDULE });
    expect(schedule.container.querySelector(".schedule .icon")).not.toBeNull();
  });
});

describe("ErrorState", () => {
  it("shows the default failure and retries", async () => {
    let retried = false;
    render(ErrorState, { onretry: () => (retried = true) });

    expect(screen.getByRole("alert")).toHaveTextContent("Could not load this page");
    expect(screen.getByRole("alert")).toHaveTextContent("Check your connection and try again.");
    screen.getByRole("button", { name: "Try Again" }).click();
    expect(retried).toBe(true);
  });

  it("supports feature copy and compact mode", () => {
    render(ErrorState, { title: "Could not load history", message: "Close and try again.", compact: true });

    expect(screen.getByRole("alert")).toHaveClass("compact");
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("supports a full-page auth failure", () => {
    render(ErrorState, { title: "Access check failed", message: "Try again.", fullPage: true });
    expect(screen.getByRole("alert")).toHaveClass("full-page");
  });
});

describe("PageHeader", () => {
  it("shows the back link, eyebrow, title, rule, meta and actions", () => {
    const { container } = render(PageHeader, {
      title: "Grade 1 Alpha",
      back: { href: "/classes", text: "Classes", label: "Back to Classes" },
      eyebrow: "Primary · Grade 1",
      meta: "22 students",
      actions: snippet("<button>Send</button>"),
    });

    const back = screen.getByRole("link", { name: "Back to Classes" });
    expect(back).toHaveAttribute("href", "/classes");
    expect(back).toHaveAttribute("title", "Back to Classes");
    expect(back).toHaveTextContent("Classes");
    // At the right end of the row of the title, after the actions, not above the title.
    const title = screen.getByRole("heading", { level: 1, name: "Grade 1 Alpha" });
    expect(title.compareDocumentPosition(back) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(back.closest(".end")).not.toBeNull();
    expect(back.closest(".end")!.lastElementChild).toBe(back);
    expect(screen.getByText("Primary · Grade 1")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Grade 1 Alpha" })).toBeInTheDocument();
    expect(container.querySelector(".rule")).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByText("22 students")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Send" })).toBeInTheDocument();
  });

  it("is only the title and the rule when nothing else is given", () => {
    const { container } = render(PageHeader, { title: "Classes" });
    expect(screen.queryByRole("link")).toBeNull();
    expect(container.querySelector(".end")).toBeNull();
    expect(container.querySelector(".eyebrow")).toBeNull();
  });
});

describe("AddButton", () => {
  it("says Add with a plus, and what it adds in its name and tooltip", async () => {
    const onclick = vi.fn();
    render(AddButton, { label: "Add Holiday", onclick });

    const button = screen.getByRole("button", { name: "Add Holiday" });
    expect(button).toHaveTextContent(/^Add$/);
    expect(button).toHaveAttribute("title", "Add Holiday");
    expect(button.querySelector(".leading svg")).not.toBeNull();
    await userEvent.click(button);
    expect(onclick).toHaveBeenCalledOnce();
  });
});

describe("Section", () => {
  it("names the section by its heading and puts Add after the other controls", () => {
    const { container } = render(Section, {
      title: "Interventions",
      filters: snippet("<span>All Tiers</span>"),
      actions: snippet("<button>Export</button>"),
      add: { label: "Add Intervention", onclick: () => {} },
      children: snippet("<p>Rows</p>"),
    });

    expect(screen.getByRole("region", { name: "Interventions" })).toContainElement(screen.getByText("Rows"));
    expect(screen.getByRole("heading", { level: 2, name: "Interventions" })).toBeInTheDocument();
    const end = container.querySelector(".end")!;
    expect(end.lastElementChild).toHaveAccessibleName("Add Intervention");
    expect(end).toContainElement(screen.getByRole("button", { name: "Export" }));
    expect(container.querySelector(".filters")).toHaveTextContent("All Tiers");
  });

  it("has no end controls when there is nothing to add or do", () => {
    const { container } = render(Section, { title: "Sign In", children: snippet("<p>Fields</p>") });
    expect(container.querySelector(".end")).toBeNull();
  });
});

describe("FilterBar", () => {
  it("groups the filters under a name and keeps the end at the right", () => {
    const { container } = render(FilterBar, { label: "Filters", children: snippet("<input aria-label='Search' />"), end: snippet("<span>412 students</span>") });

    expect(screen.getByRole("group", { name: "Filters" })).toContainElement(screen.getByRole("textbox", { name: "Search" }));
    expect(container.querySelector(".end")).toHaveTextContent("412 students");
  });

  it("lays the filters in one wrapping row, with the search capped and the selects 140px", () => {
    const source = Object.values(import.meta.glob("/src/lib/components/ui/FilterBar.svelte", { query: "?raw", import: "default", eager: true }) as Record<string, string>)[0]!;
    const bar = source.match(/\.filter-bar \{([^}]*?):global/s)![1]!;
    expect(bar).toContain("display: flex;");
    expect(bar).toContain("flex-wrap: wrap;");
    expect(bar).toContain("gap: var(--space-3);");
    expect(source).toMatch(/:global\(\.search\) \{\s*flex: 1 1 17\.5rem;\s*max-width: 22\.5rem;/);
    expect(source).toMatch(/:global\(\.field \.trigger\) \{\s*min-width: 8\.75rem;/);
  });

  it("is a form that applies on Enter when it has a submit", async () => {
    const onsubmit = vi.fn();
    render(FilterBar, { label: "Filters", children: snippet("<input aria-label='Search' />"), onsubmit });

    await userEvent.type(screen.getByRole("textbox", { name: "Search" }), "ana{Enter}");
    expect(screen.getByRole("form", { name: "Filters" })).toBeInTheDocument();
    expect(onsubmit).toHaveBeenCalledOnce();
  });
});

describe("InlineLoader", () => {
  it("announces the label as a status", () => {
    render(InlineLoader, { label: "Loading..." });
    expect(screen.getByRole("status")).toHaveTextContent("Loading...");
  });
});

describe("Badge", () => {
  it("shows its label", () => {
    render(Badge, { label: "Homeroom" });
    expect(screen.getByText("Homeroom")).toBeInTheDocument();
  });

  it("shows a status as a colored dot, and a plain label without one", () => {
    const { rerender } = render(Badge, { label: "Active", tone: BadgeTone.SUCCESS });
    expect(screen.getByText("Active")).toHaveClass("success");
    expect(screen.getByText("Active")).not.toHaveClass("plain");

    rerender({ label: "Active", tone: BadgeTone.SUCCESS, dot: false });
    expect(screen.getByText("Active")).toHaveClass("plain");
  });
});

describe("ClassCard", () => {
  it("links to the class with its meta and duties", () => {
    render(ClassCard, { href: "/classes/1", name: "Grade 1 Alpha", meta: "Elementary · Grade 1", duties: ["Homeroom", "Math"] });

    const link = screen.getByRole("link", { name: /Grade 1 Alpha/ });
    expect(link).toHaveAttribute("href", "/classes/1");
    expect(link).toHaveTextContent("Elementary · Grade 1");
    expect(screen.getByText("Homeroom")).toBeInTheDocument();
    expect(screen.getByText("Math")).toBeInTheDocument();
  });
});

describe("StatRow", () => {
  it("shows each label, figure and change as a term with its values", () => {
    render(StatRow, { label: "Summary", stats: [{ label: "Present Today", value: "96.4%", change: "+1.2 pts vs last week" }, { label: "Classes", value: "24" }] });
    const list = screen.getByText("96.4%").closest("dl")!;
    expect(list).toHaveAttribute("aria-label", "Summary");
    expect(screen.getByText("Present Today").tagName).toBe("DT");
    expect(screen.getByText("96.4%").tagName).toBe("DD");
    expect(screen.getByText("+1.2 pts vs last week")).toHaveClass("change");
    expect(list.querySelectorAll(".change")).toHaveLength(1);
  });
});

describe("DetailList", () => {
  const text = (html: string) => createRawSnippet(() => ({ render: () => html }));

  it("is a labelled list of rows", () => {
    const { container } = render(DetailList, { label: "Facts", children: text("<div><dt>Tier</dt><dd>Tier 2</dd></div>") });
    expect(container.querySelector("dl.detail-list")).toHaveAttribute("aria-label", "Facts");
  });

  it("puts the label in a term and the value in its definition", () => {
    const { container } = render(DetailItem, { label: "Owner", children: text("<span>Rina Hapsari</span>") });
    expect(container.querySelector("dt")).toHaveTextContent("Owner");
    expect(container.querySelector("dd")).toHaveTextContent("Rina Hapsari");
  });
});

describe("PeriodStepper", () => {
  it("shows the period between named arrows that move it", async () => {
    const onprevious = vi.fn();
    const onnext = vi.fn();
    render(PeriodStepper, { text: "This Week", previousLabel: "Previous Period", nextLabel: "Next Period", onprevious, onnext });
    expect(screen.getByText("This Week")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Previous Period" }));
    await userEvent.click(screen.getByRole("button", { name: "Next Period" }));
    expect(onprevious).toHaveBeenCalledOnce();
    expect(onnext).toHaveBeenCalledOnce();
  });

  it("disables an arrow that cannot move", () => {
    render(PeriodStepper, { text: "Today", previousLabel: "Previous Day", nextLabel: "Next Day", canNext: false, onprevious: vi.fn(), onnext: vi.fn() });
    expect(screen.getByRole("button", { name: "Next Day" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Previous Day" })).toBeEnabled();
  });
});

describe("StickyBar", () => {
  const html = (markup: string) => createRawSnippet(() => ({ render: () => markup }));

  it("is a named region with the message and the actions", () => {
    render(StickyBar, { label: "Report Actions", children: html("<span>Saved 2 minutes ago</span>"), actions: html("<button>Save</button>") });
    const region = screen.getByRole("region", { name: "Report Actions" });
    expect(region).toHaveTextContent("Saved 2 minutes ago");
    expect(screen.getByRole("button", { name: "Save" })).toBeInTheDocument();
  });
});

describe("SplitPane", () => {
  const html = (markup: string) => createRawSnippet(() => ({ render: () => markup }));

  it("puts the panel in a named aside beside the work", () => {
    const { container } = render(SplitPane, { panelLabel: "Review", panel: html("<p>Panel</p>"), children: html("<p>Work</p>") });
    expect(screen.getByRole("complementary", { name: "Review" })).toHaveTextContent("Panel");
    expect(container.querySelector(".split-pane")).toHaveClass("with-panel");
  });

  it("is one column without a panel", () => {
    const { container } = render(SplitPane, { children: html("<p>Work</p>") });
    expect(container.querySelector("aside")).toBeNull();
    expect(container.querySelector(".split-pane")).not.toHaveClass("with-panel");
  });
});

describe("ListDetail", () => {
  const html = (markup: string) => createRawSnippet(() => ({ render: () => markup }));

  it("shows a named list beside the detail", () => {
    render(ListDetail, { label: "Goals", list: html("<li>Goal 1</li>"), children: html("<p>Goal 1 in full</p>") });
    expect(screen.getByRole("list", { name: "Goals" })).toHaveTextContent("Goal 1");
    expect(screen.getByText("Goal 1 in full")).toBeInTheDocument();
  });

  it("marks the chosen item and picks one on click", async () => {
    const onselect = vi.fn();
    render(ListDetailItem, { selected: true, meta: "Goal 1 · Communication", onselect, children: html("<span>Asks for help</span>") });
    const item = screen.getByRole("button", { name: /Asks for help/ });
    expect(item).toHaveAttribute("aria-current", "true");
    expect(item).toHaveTextContent("Goal 1 · Communication");
    await userEvent.click(item);
    expect(onselect).toHaveBeenCalledOnce();
  });
});

describe("Dialog", () => {
  const html = (markup: string) => createRawSnippet(() => ({ render: () => markup }));

  it("has a Close button beside the title", async () => {
    const onclose = vi.fn();
    render(Dialog, { id: "d", title: "Add Holiday", open: true, onclose, children: html("<p>Body</p>") });
    await userEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(onclose).toHaveBeenCalledOnce();
  });

  it("stays centered in the window", () => {
    const sources = Object.values(import.meta.glob(["/src/lib/components/ui/Dialog.svelte", "/src/lib/components/ui/ConfirmDialog.svelte"], { query: "?raw", import: "default", eager: true }) as Record<string, string>);
    expect(sources).toHaveLength(2);
    for (const source of sources) expect(source).toMatch(/\.dialog \{[^}]*margin: auto;/s);
  });
});
