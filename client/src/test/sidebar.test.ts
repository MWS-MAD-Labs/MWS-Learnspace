import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { NavLabel, NavSectionLabel, ShellText } from "#lib/constants/copy.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { validMe } from "./auth-fixtures.ts";
import { OTHER_PERMISSION, testSections } from "./nav-fixtures.ts";

const { page } = vi.hoisted(() => ({ page: { url: new URL("http://app.test/") } }));
vi.mock("$app/state", () => ({ page }));

const { default: Sidebar } = await import("#lib/components/layout/Sidebar.svelte");

const renderSidebar = (permissions: string[], props: { collapsed?: boolean; ontoggle?: () => void } = {}) =>
  render(Sidebar, { user: validMe({ permissions }), sections: testSections, ...props });

describe("Sidebar sections", () => {
  it("hides a section the user has no item in", () => {
    renderSidebar([Permission.USE]);
    expect(screen.queryByText(NavSectionLabel.LEARNING)).toBeNull();
  });

  it("labels a section and never folds it", () => {
    renderSidebar([Permission.USE, OTHER_PERMISSION]);
    expect(screen.getByText(NavSectionLabel.LEARNING)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: NavSectionLabel.LEARNING })).toBeNull();
    expect(screen.getByRole("list", { name: NavSectionLabel.LEARNING })).toBeInTheDocument();
  });

  it("keeps a section without a label", () => {
    renderSidebar([Permission.USE]);
    expect(screen.getAllByRole("link")[0]).toHaveAttribute("aria-current", "page");
  });

  it("places Back to Hub before the user profile", () => {
    const { container } = renderSidebar([Permission.USE]);
    const hub = screen.getByRole("link", { name: "Back to MWS Hub" });
    const profile = container.querySelector(".user-card")!;

    expect(hub.compareDocumentPosition(profile) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(profile).toContainElement(screen.getByText("Test Teacher"));
    expect(profile).toContainElement(screen.getByText("Teacher"));
  });
});

describe("Sidebar fold", () => {
  it("folds to icons with the name of each item as its label and tooltip", () => {
    renderSidebar([Permission.USE, OTHER_PERMISSION], { collapsed: true });
    const dashboard = screen.getAllByRole("link", { name: NavLabel.DASHBOARD })[0]!;

    expect(dashboard).toHaveAttribute("title", NavLabel.DASHBOARD);
    expect(dashboard.querySelector("svg")).not.toBeNull();
    expect(screen.queryByText(NavSectionLabel.LEARNING)).toBeNull();
    expect(screen.queryByText("Test Teacher")).toBeNull();
    expect(screen.queryByAltText(ShellText.BRAND)).toBeNull();
  });

  it("names the toggle by what it does next", async () => {
    const ontoggle = vi.fn();
    const { rerender } = renderSidebar([Permission.USE], { ontoggle });
    const toggle = screen.getByRole("button", { name: ShellText.COLLAPSE_MENU });
    expect(toggle).toHaveAttribute("aria-expanded", "true");

    await userEvent.click(toggle);
    expect(ontoggle).toHaveBeenCalledOnce();

    await rerender({ collapsed: true, ontoggle });
    expect(screen.getByRole("button", { name: ShellText.EXPAND_MENU })).toHaveAttribute("aria-expanded", "false");
  });

  it("has no toggle in the drawer", () => {
    renderSidebar([Permission.USE]);
    expect(screen.queryByRole("button", { name: ShellText.COLLAPSE_MENU })).toBeNull();
  });
});
