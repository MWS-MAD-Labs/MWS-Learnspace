import { render, screen } from "@testing-library/svelte";
import { createRawSnippet } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AttendanceRequestText } from "#lib/constants/copy.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { Route } from "#lib/constants/routes.ts";
import { validMe } from "./auth-fixtures.ts";

const { goto } = vi.hoisted(() => ({ goto: vi.fn() }));
const pageState = vi.hoisted(() => ({ url: new URL("http://app.test/attendance-requests") }));

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto }));
vi.mock("$app/state", () => ({
  page: {
    get url() {
      return pageState.url;
    },
  },
}));

const { default: Layout } = await import("../routes/(app)/attendance-requests/+layout.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");

const children = createRawSnippet(() => ({ render: () => "<p>Section</p>" }));
const open = (path: string, permissions: Permission[]) => {
  pageState.url = new URL(`http://app.test${path}`);
  session.user = validMe({ permissions });
  return render(Layout, { children });
};
const TEACHER = [Permission.USE, Permission.ATTENDANCE_RECORD];
const PRINCIPAL = [Permission.USE, Permission.ATTENDANCE_READ, Permission.ATTENDANCE_APPROVE];
const BOTH = [Permission.USE, Permission.ATTENDANCE_READ, Permission.ATTENDANCE_MANAGE, Permission.ATTENDANCE_APPROVE];

describe("attendance requests layout", () => {
  afterEach(() => {
    session.user = null;
    goto.mockClear();
  });

  it("shows no tab bar to someone who only asks, and the section as it is", () => {
    open(Route.ATTENDANCE_REQUESTS, TEACHER);

    expect(screen.getByRole("heading", { level: 1, name: AttendanceRequestText.TITLE })).toBeInTheDocument();
    expect(screen.getByText("Section")).toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: AttendanceRequestText.NAVIGATION })).toBeNull();
    expect(goto).not.toHaveBeenCalled();
  });

  it("shows no tab bar to someone who only decides", () => {
    open(Route.ATTENDANCE_REQUESTS_REVIEW, PRINCIPAL);

    expect(screen.getByText("Section")).toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: AttendanceRequestText.NAVIGATION })).toBeNull();
  });

  it("shows both tabs, the current one marked, to someone who asks and decides", () => {
    open(Route.ATTENDANCE_REQUESTS_REVIEW, BOTH);

    expect(screen.getByRole("link", { name: AttendanceRequestText.MY_REQUESTS })).toHaveAttribute("href", Route.ATTENDANCE_REQUESTS);
    expect(screen.getByRole("link", { name: AttendanceRequestText.TO_REVIEW })).toHaveAttribute("aria-current", "page");
  });

  it("sends someone who only decides from My Requests to To Review, and shows nothing meanwhile", async () => {
    open(Route.ATTENDANCE_REQUESTS, PRINCIPAL);

    await vi.waitFor(() => expect(goto).toHaveBeenCalledWith(Route.ATTENDANCE_REQUESTS_REVIEW, { replaceState: true }));
    expect(screen.queryByText("Section")).toBeNull();
  });

  it("sends someone who only asks from To Review to My Requests", async () => {
    open(Route.ATTENDANCE_REQUESTS_REVIEW, TEACHER);

    await vi.waitFor(() => expect(goto).toHaveBeenCalledWith(Route.ATTENDANCE_REQUESTS, { replaceState: true }));
    expect(screen.queryByText("Section")).toBeNull();
  });

  it("sends someone with no part in it home", async () => {
    open(Route.ATTENDANCE_REQUESTS, [Permission.USE]);

    await vi.waitFor(() => expect(goto).toHaveBeenCalledWith(Route.HOME, { replaceState: true }));
    expect(screen.queryByText("Section")).toBeNull();
  });
});
