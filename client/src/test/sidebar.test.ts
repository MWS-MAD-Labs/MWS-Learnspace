import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NavSectionLabel } from "#lib/constants/copy.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { layout } from "#lib/stores/layout.svelte.ts";
import { validMe } from "./auth-fixtures.ts";
import { OTHER_PERMISSION, testSections } from "./nav-fixtures.ts";

const { page } = vi.hoisted(() => ({ page: { url: new URL("http://app.test/") } }));
vi.mock("$app/state", () => ({ page }));

const { default: Sidebar } = await import("#lib/components/layout/Sidebar.svelte");

const renderSidebar = (permissions: string[]) =>
  render(Sidebar, { user: validMe({ permissions }), sections: testSections });

describe("Sidebar sections", () => {
  afterEach(() => {
    layout.collapsed = [];
  });

  it("hides a section the user has no item in", () => {
    renderSidebar([Permission.USE]);
    expect(screen.queryByRole("button", { name: NavSectionLabel.LEARNING })).toBeNull();
  });

  it("collapses and opens a labelled section", async () => {
    const { container } = renderSidebar([Permission.USE, OTHER_PERMISSION]);
    const heading = screen.getByRole("button", { name: NavSectionLabel.LEARNING });
    expect(heading).toHaveAttribute("aria-expanded", "true");
    expect(container.querySelector("#nav-section-learning")).not.toBeNull();

    await userEvent.click(heading);
    expect(heading).toHaveAttribute("aria-expanded", "false");
    expect(container.querySelector("#nav-section-learning")).toBeNull();

    await userEvent.click(heading);
    expect(container.querySelector("#nav-section-learning")).not.toBeNull();
  });

  it("keeps a section without a label always open", () => {
    renderSidebar([Permission.USE]);
    expect(screen.getAllByRole("link")[0]).toHaveAttribute("aria-current", "page");
  });

  it("places Back to Hub before the separated user profile", () => {
    const { container } = renderSidebar([Permission.USE]);
    const hub = screen.getByRole("link", { name: "Back to MWS Hub" });
    const profile = container.querySelector(".profile")!;

    expect(hub.compareDocumentPosition(profile) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(profile).toContainElement(screen.getByText("Test Teacher"));
    expect(profile).toContainElement(screen.getByText("teacher@millennia21.id"));
  });
});
