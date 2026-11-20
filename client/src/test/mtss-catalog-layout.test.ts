import { render, screen } from "@testing-library/svelte";
import { createRawSnippet } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CatalogText, GoalCatalogText, StrategyCatalogText } from "#lib/constants/copy.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { MTSS_CATALOG_GOALS_ROUTE, MTSS_CATALOG_STRATEGIES_ROUTE, Route } from "#lib/constants/routes.ts";
import { catalogTabs } from "#lib/utils/mtss-catalog.ts";
import { validMe } from "./auth-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
const pageState = vi.hoisted(() => ({ url: new URL("http://localhost/mtss-catalog/goals") }));
vi.mock("$app/state", () => ({ page: pageState }));

const { default: CatalogLayout } = await import("../routes/(app)/mtss-catalog/+layout.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");

const children = createRawSnippet(() => ({ render: () => "<p>The part</p>" }));
const MANAGER = [Permission.USE, Permission.MTSS_READ, Permission.MTSS_WRITE, Permission.MTSS_MANAGE];

afterEach(() => {
  session.user = null;
});

describe("the parts of the catalog", () => {
  it("are for a manager only, as the Focus Areas, the Goals and the Strategies", () => {
    expect(catalogTabs(MANAGER).map((tab) => tab.label)).toEqual([GoalCatalogText.TAB_FOCUS_AREAS, GoalCatalogText.TAB_GOALS, StrategyCatalogText.TAB_STRATEGIES]);
    expect(catalogTabs(MANAGER).map((tab) => tab.href)).toEqual([Route.MTSS_CATALOG, MTSS_CATALOG_GOALS_ROUTE, MTSS_CATALOG_STRATEGIES_ROUTE]);
    expect(catalogTabs([Permission.USE, Permission.MTSS_READ, Permission.MTSS_WRITE])).toEqual([]);
  });

  it("show the tabs and the part to a manager, with the current tab marked, and only the Goals for its own address", () => {
    session.user = validMe({ permissions: MANAGER });
    render(CatalogLayout, { children });

    expect(screen.getByText("The part")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: GoalCatalogText.TAB_GOALS })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: GoalCatalogText.TAB_FOCUS_AREAS })).not.toHaveAttribute("aria-current");
  });

  it("show a refusal and no part to someone who is not a manager", () => {
    session.user = validMe({ permissions: [Permission.USE, Permission.MTSS_READ] });
    render(CatalogLayout, { children });

    expect(screen.queryByText("The part")).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: GoalCatalogText.TAB_GOALS })).not.toBeInTheDocument();
    expect(screen.getByText(CatalogText.FORBIDDEN)).toBeInTheDocument();
  });
});
