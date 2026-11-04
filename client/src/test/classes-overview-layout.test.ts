import { render, screen } from "@testing-library/svelte";
import { createRawSnippet } from "svelte";
import { expect, it, vi } from "vitest";
import { ClassText } from "#lib/constants/copy.ts";

const pageState = vi.hoisted(() => ({ url: new URL("http://app.test/classes") }));
vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/state", () => ({ page: pageState }));

const { default: Layout } = await import("../routes/(app)/classes/(overview)/+layout.svelte");
const children = createRawSnippet(() => ({ render: () => "<p>Content</p>" }));

it("shows Classes without an Analytics tab", () => {
  render(Layout, { children });

  expect(screen.getByRole("heading", { name: ClassText.TITLE })).toBeInTheDocument();
  expect(screen.getByText("Content")).toBeInTheDocument();
  expect(screen.queryByRole("navigation")).toBeNull();
});
