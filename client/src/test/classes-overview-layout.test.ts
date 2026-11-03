import { render, screen } from "@testing-library/svelte";
import { createRawSnippet } from "svelte";
import { afterEach, expect, it, vi } from "vitest";
import { ClassesTabLabel } from "#lib/constants/copy.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { Route } from "#lib/constants/routes.ts";
import { validMe } from "./auth-fixtures.ts";

const pageState = vi.hoisted(() => ({ url: new URL("http://app.test/classes") }));
vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/state", () => ({ page: pageState }));

const { default: Layout } = await import("../routes/(app)/classes/(overview)/+layout.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");
const children = createRawSnippet(() => ({ render: () => "<p>Content</p>" }));

afterEach(() => {
  session.user = null;
});

it("shows Classes and Analytics tabs to attendance readers", () => {
  session.user = validMe({ permissions: [Permission.USE, Permission.ATTENDANCE_READ] });
  render(Layout, { children });

  expect(screen.getByRole("link", { name: ClassesTabLabel.CLASSES })).toHaveAttribute("href", Route.CLASSES);
  expect(screen.getByRole("link", { name: ClassesTabLabel.ANALYTICS })).toHaveAttribute("href", Route.CLASSES_ANALYTICS);
});

it("hides the tab bar without attendance read", () => {
  session.user = validMe({ permissions: [Permission.USE] });
  render(Layout, { children });

  expect(screen.queryByRole("navigation", { name: ClassesTabLabel.NAVIGATION })).toBeNull();
});
