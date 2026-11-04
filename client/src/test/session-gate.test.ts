import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { createRawSnippet } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AuthText, ButtonLabel } from "#lib/constants/copy.ts";
import { HUB_URL, mockFetch, mockLocation, validMe } from "./auth-fixtures.ts";

vi.mock("mws-central-auth/client", () => ({ keepFresh: () => () => {}, watchSession: () => () => {} }));
vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto: vi.fn() }));

const { default: SessionGate } = await import("#lib/components/auth/SessionGate.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");

const children = createRawSnippet(() => ({ render: () => "<p>Protected content</p>" }));
const renderGate = () => render(SessionGate, { children });

describe("SessionGate", () => {
  afterEach(() => {
    session.stop();
    session.user = null;
    vi.unstubAllGlobals();
  });

  it("shows the loader while checking", () => {
    vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));
    renderGate();

    expect(screen.getByRole("status")).toHaveTextContent(AuthText.CHECKING);
    expect(screen.queryByText("Protected content")).toBeNull();
  });

  it("shows the content when signed in", async () => {
    mockFetch(200, { data: validMe() });
    renderGate();

    expect(await screen.findByText("Protected content")).toBeInTheDocument();
  });

  it("shows signing in and redirects on 401", async () => {
    mockFetch(401);
    const assign = mockLocation();
    renderGate();

    expect(await screen.findByText(AuthText.SIGNING_IN)).toBeInTheDocument();
    expect(assign).toHaveBeenCalledOnce();
    expect(screen.queryByText("Protected content")).toBeNull();
  });

  it("shows no access with a way back to the Hub", async () => {
    mockFetch(403);
    const assign = mockLocation();
    renderGate();

    expect(await screen.findByRole("heading", { name: AuthText.DENIED_TITLE })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: ButtonLabel.BACK_TO_HUB }));
    expect(assign).toHaveBeenCalledWith(HUB_URL);
  });

  it("shows the failure screen and retries", async () => {
    mockFetch(503);
    renderGate();

    expect(await screen.findByRole("alert")).toHaveTextContent(AuthText.UNAVAILABLE_MESSAGE);
    await userEvent.click(await screen.findByRole("button", { name: ButtonLabel.TRY_AGAIN }));
    mockFetch(200, { data: validMe() });
    await userEvent.click(await screen.findByRole("button", { name: ButtonLabel.TRY_AGAIN }));

    expect(await screen.findByText("Protected content")).toBeInTheDocument();
  });
});
