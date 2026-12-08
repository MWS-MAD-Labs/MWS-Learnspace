import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { createRawSnippet } from "svelte";
import { describe, expect, it, vi } from "vitest";
import ReviewBar from "#lib/components/review/ReviewBar.svelte";
import ReviewTrail from "#lib/components/review/ReviewTrail.svelte";
import RevisionDialog from "#lib/components/review/RevisionDialog.svelte";
import TabRow from "#lib/components/ui/TabRow.svelte";
import { BadgeTone } from "#lib/constants/ui.ts";
import { TabBarState, type BarAction } from "#lib/stores/tab-bar.svelte.ts";

const labels = { region: "Review", view: "View", revise: "Request Revision", approve: "Approve", send: "Send" };
const bar = (overrides: Record<string, unknown> = {}) => ({ labels, status: { label: "Coordinator Review", tone: BadgeTone.INFO }, canReview: false, saving: false, onapprove: vi.fn(), onrevise: vi.fn(), ...overrides });

describe("the review bar every reviewed report uses", () => {
  it("shows where the report stands and the eye, and nothing to decide for one who may not", async () => {
    const onview = vi.fn();
    render(ReviewBar, bar({ onview }));

    expect(screen.getByText("Coordinator Review")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "View" }));
    expect(onview).toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Approve" })).toBeNull();
  });

  it("gives the reviewer Request Revision and Approve", async () => {
    const props = bar({ canReview: true });
    render(ReviewBar, props);

    await userEvent.click(screen.getByRole("button", { name: "Request Revision" }));
    await userEvent.click(screen.getByRole("button", { name: "Approve" }));

    expect(props.onrevise).toHaveBeenCalled();
    expect(props.onapprove).toHaveBeenCalled();
  });

  it("draws Send only when it is not at the right of the row of tabs", () => {
    const { unmount } = render(ReviewBar, bar({ canSubmit: true, onsend: vi.fn() }));
    expect(screen.getByRole("button", { name: "Send" })).toBeInTheDocument();
    unmount();
    render(ReviewBar, bar({ canSubmit: true, onsend: vi.fn(), sendHosted: true }));
    expect(screen.queryByRole("button", { name: "Send" })).toBeNull();
  });

  it("lets the caller put its own way of looking in place of the eye", () => {
    render(ReviewBar, bar({ view: createRawSnippet(() => ({ render: () => "<button>Two ways</button>" })) }));
    expect(screen.getByRole("button", { name: "Two ways" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "View" })).toBeNull();
  });
});

describe("the dialog that sends a report back", () => {
  const props = (overrides: Record<string, unknown> = {}) => ({
    id: "any-revision",
    title: "Send Back",
    commentLabel: "What should change",
    closeLabel: "Close",
    confirmLabel: "Send It Back",
    open: true,
    comment: "",
    maxLength: 2000,
    saving: false,
    canSubmit: false,
    oncomment: vi.fn(),
    onsubmit: vi.fn(),
    onclose: vi.fn(),
    ...overrides,
  });

  it("keeps the button off until there is a reason, and sends the reason typed", async () => {
    const first = props();
    const { unmount } = render(RevisionDialog, first);
    expect(await screen.findByRole("button", { name: "Send It Back" })).toBeDisabled();
    await userEvent.type(screen.getByLabelText("What should change"), "a");
    expect(first.oncomment).toHaveBeenCalledWith("a");
    unmount();

    const ready = props({ comment: "Add more.", canSubmit: true });
    render(RevisionDialog, ready);
    await userEvent.click(await screen.findByRole("button", { name: "Send It Back" }));
    expect(ready.onsubmit).toHaveBeenCalled();
  });

  it("says why it was refused", async () => {
    render(RevisionDialog, props({ refusal: "The report changed." }));
    expect(await screen.findByRole("alert")).toHaveTextContent("The report changed.");
  });
});

describe("the review trail every reviewed report uses", () => {
  it("reads each step with what, who, when and the reason", () => {
    render(ReviewTrail, { steps: [{ key: "1", what: "Sent back", who: "Koordinator", when: "27 Nov 2026", comment: "Add more." }, { key: "2", what: "Sent", who: "Wali", when: "26 Nov 2026" }], empty: "Nothing yet." });
    expect(screen.getByText("Sent back")).toBeInTheDocument();
    expect(screen.getByText("Add more.")).toBeInTheDocument();
    expect(screen.getByText("Wali")).toBeInTheDocument();
  });

  it("says so when there is nothing", () => {
    render(ReviewTrail, { steps: [], empty: "Nothing yet." });
    expect(screen.getByText("Nothing yet.")).toBeInTheDocument();
  });
});

describe("the row of tabs and the bar of buttons at its right", () => {
  const tabs = [{ label: "One", href: "/a" }, { label: "Two", href: "/b" }];
  const action = (overrides: Partial<BarAction> = {}): BarAction => ({ key: "send", label: "Send to Coordinator", primary: true, disabled: false, loading: false, run: vi.fn(), ...overrides });

  it("shows the tabs and the buttons, and not the tabs when there is only one", () => {
    const { unmount } = render(TabRow, { label: "Sections", tabs, current: "/a", actions: [action()] });
    expect(screen.getByRole("link", { name: "Two" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Send to Coordinator" })).toBeInTheDocument();
    unmount();
    render(TabRow, { label: "Sections", tabs: [tabs[0]!], current: "/a", actions: [action()] });
    expect(screen.queryByRole("link", { name: "One" })).toBeNull();
    expect(screen.getByRole("button", { name: "Send to Coordinator" })).toBeInTheDocument();
  });

  it("draws a plain action as text in the burgundy and the others in a box", () => {
    render(TabRow, { label: "Sections", tabs, current: "/a", actions: [action({ plain: true }), action({ key: "other", label: "Approve" })] });

    expect(screen.getByRole("button", { name: "Send to Coordinator" })).toHaveClass("link");
    expect(screen.getByRole("button", { name: "Approve" })).not.toHaveClass("link");
  });

  it("is not there at all with one tab and no button", () => {
    const { container } = render(TabRow, { label: "Sections", tabs: [tabs[0]!], current: "/a" });
    expect(container.querySelector(".tabrow")).toBeNull();
  });

  it("keeps the buttons a page claimed, in the order they came, and drops them when the page goes", () => {
    const state = new TabBarState();
    state.claim("one", [action({ key: "a" })]);
    state.claim("two", [action({ key: "b" })]);
    expect(state.items.map((item) => item.key)).toEqual(["a", "b"]);
    state.claim("one", [action({ key: "c" })]);
    expect(state.items.map((item) => item.key)).toEqual(["b", "c"]);
    state.hosted = true;
    expect(state.holds("two")).toBe(true);
    state.release("two");
    expect(state.items.map((item) => item.key)).toEqual(["c"]);
    expect(state.holds("two")).toBe(false);
  });
});
