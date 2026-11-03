import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ButtonLabel, ErrorText } from "#lib/constants/copy.ts";
import { Route } from "#lib/constants/routes.ts";
import { errorPageText } from "#lib/utils/error-page.ts";

const { page, goto } = vi.hoisted(() => ({ page: { status: 404 }, goto: vi.fn() }));
vi.mock("$app/state", () => ({ page }));
vi.mock("$app/navigation", () => ({ goto }));

const { default: ErrorPage } = await import("../routes/+error.svelte");

describe("errorPageText", () => {
  it("uses the not found text for 404", () => {
    expect(errorPageText(404).title).toBe(ErrorText.NOT_FOUND_TITLE);
  });

  it.each([500, 403])("uses the generic text for %d", (status) => {
    expect(errorPageText(status).title).toBe(ErrorText.GENERIC_TITLE);
  });
});

describe("+error page", () => {
  it("shows the not found page and goes home", async () => {
    page.status = 404;
    render(ErrorPage);

    expect(screen.getByRole("heading", { name: ErrorText.NOT_FOUND_TITLE })).toBeInTheDocument();
    expect(screen.getByText("404")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: ButtonLabel.BACK_HOME }));
    expect(goto).toHaveBeenCalledWith(Route.HOME);
  });

  it("shows the generic message for other errors", () => {
    page.status = 500;
    render(ErrorPage);
    expect(screen.getByRole("heading", { name: ErrorText.GENERIC_TITLE })).toBeInTheDocument();
  });
});
