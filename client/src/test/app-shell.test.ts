import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { createRawSnippet } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ButtonLabel, NavLabel, ShellText } from "#lib/constants/copy.ts";
import { ApiPath } from "#lib/constants/api.ts";
import { holidays } from "#lib/stores/holidays.svelte.ts";
import { layout } from "#lib/stores/layout.svelte.ts";
import { StorageKey } from "#lib/constants/ui.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { holidayItem } from "./holiday-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";

const { page } = vi.hoisted(() => ({ page: { url: new URL("http://app.test/") } }));
vi.mock("$app/state", () => ({ page }));
vi.mock("$app/navigation", () => ({ goto: vi.fn() }));
vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));

const { default: AppShell } = await import("#lib/components/layout/AppShell.svelte");

const children = createRawSnippet(() => ({ render: () => "<p>Page content</p>" }));
const renderShell = (user = validMe()) => render(AppShell, { user, children });

describe("AppShell", () => {
  afterEach(() => {
    holidays.reset();
    layout.closeMenu();
    layout.sidebarCollapsed = false;
    localStorage.clear();
    vi.unstubAllGlobals();
  });

  it("loads the school holidays once for every page", async () => {
    const fetch = mockApi({ [ApiPath.SCHOOL_HOLIDAYS]: [ok([holidayItem()])] });

    renderShell();
    renderShell();

    await vi.waitFor(() => expect(holidays.items).toHaveLength(1));
    expect(fetch.mock.calls.filter(([input]) => String(input).endsWith(ApiPath.SCHOOL_HOLIDAYS))).toHaveLength(1);
  });

  it("lets the page fill the width beside the sidebar, with no cap", () => {
    const source = Object.values(import.meta.glob("/src/lib/components/layout/AppShell.svelte", { query: "?raw", import: "default", eager: true }) as Record<string, string>)[0]!;
    const content = source.match(/\.content \{([^}]*)\}/)![1]!;
    expect(content).not.toContain("max-width");
  });

  it("renders the page inside the shell", () => {
    renderShell();
    expect(screen.getByRole("main")).toHaveTextContent("Page content");
  });

  it("marks the current nav item", () => {
    renderShell();
    const nav = screen.getByRole("navigation", { name: ShellText.NAVIGATION });
    expect(nav.querySelector('[aria-current="page"]')).toHaveTextContent(NavLabel.DASHBOARD);
  });

  it("shows an icon next to each nav item", () => {
    renderShell();
    expect(screen.getByRole("link", { name: NavLabel.DASHBOARD }).querySelector("svg")).not.toBeNull();
  });

  it("hides nav items without permission", () => {
    renderShell(validMe({ permissions: [] }));
    expect(screen.queryByRole("link", { name: NavLabel.DASHBOARD })).toBeNull();
  });

  it("shows the user initials, name and role in the profile, without a role badge", () => {
    renderShell(validMe({ full_name: null, email: "ana.putri@millennia21.id" }));
    expect(screen.getByText("AP")).toBeInTheDocument();
    expect(screen.getByText("ana.putri@millennia21.id")).toBeInTheDocument();
    expect(screen.getByText("Teacher")).toBeInTheDocument();
    expect(document.querySelector(".role-badge")).toBeNull();
  });

  it("shows where the person is and the school time in the header", () => {
    page.url = new URL("http://app.test/classes/abc");
    renderShell();
    const crumbs = screen.getByRole("navigation", { name: ShellText.BREADCRUMB });
    expect(crumbs).toHaveTextContent(/^Learning\s*\/\s*Classes$/);
    expect(crumbs.querySelector('[aria-current="page"]')).toHaveTextContent(NavLabel.CLASSES);
    page.url = new URL("http://app.test/");
  });

  it("folds the sidebar to a rail and back, remembering it", async () => {
    renderShell();
    await userEvent.click(screen.getByRole("button", { name: ShellText.COLLAPSE_MENU }));
    expect(document.querySelector(".shell")).toHaveClass("collapsed");
    expect(localStorage.getItem(StorageKey.SIDEBAR_COLLAPSED)).toBe("true");

    await userEvent.click(screen.getByRole("button", { name: ShellText.EXPAND_MENU }));
    expect(document.querySelector(".shell")).not.toHaveClass("collapsed");
  });

  it("links back to the Hub home from the user's session", () => {
    renderShell(validMe({ hub: { home_url: "http://hub.test/home", refresh_url: "http://hub.test/auth/refresh" } }));
    expect(screen.getByRole("link", { name: ButtonLabel.BACK_TO_HUB })).toHaveAttribute("href", "http://hub.test/home");
  });

  it("opens the menu and closes it with the backdrop", async () => {
    renderShell();
    const toggle = screen.getByRole("button", { name: ShellText.OPEN_MENU });
    expect(toggle).toHaveAttribute("aria-expanded", "false");

    await userEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");

    await userEvent.click(screen.getByRole("button", { name: ShellText.CLOSE_MENU }));
    expect(toggle).toHaveAttribute("aria-expanded", "false");
  });

  it("closes the menu with Escape", async () => {
    renderShell();
    await userEvent.click(screen.getByRole("button", { name: ShellText.OPEN_MENU }));
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("button", { name: ShellText.CLOSE_MENU })).toBeNull();
  });
});
