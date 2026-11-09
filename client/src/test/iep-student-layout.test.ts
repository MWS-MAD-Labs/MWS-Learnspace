import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { createRawSnippet } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { iepStudentPath } from "#lib/constants/api.ts";
import { ButtonLabel, IepTabLabel, IepText } from "#lib/constants/copy.ts";
import { IepPlanStatus } from "#lib/constants/iep.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { iepEvidenceRoute, iepStudentReportsRoute, iepStudentRoute, Route } from "#lib/constants/routes.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";
import { IEP_STUDENT_ID, iepDesign } from "./iep-fixtures.ts";

const { goto, pageState } = vi.hoisted(() => ({ goto: vi.fn(), pageState: { params: {} as Record<string, string>, url: new URL("http://app.test/iep") } }));
vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto }));
vi.mock("$app/state", () => ({ page: pageState }));

const { default: Layout } = await import("../routes/(app)/iep/students/[id]/+layout.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");

const DESIGN = iepStudentPath(IEP_STUDENT_ID);
const children = createRawSnippet(() => ({ render: () => "<p>Tab content</p>" }));
const tabs = () => screen.queryByRole("navigation", { name: IepTabLabel.NAVIGATION });

const open = async (status: IepPlanStatus, path = iepStudentRoute(IEP_STUDENT_ID)) => {
  pageState.params = { id: IEP_STUDENT_ID };
  pageState.url = new URL(`http://app.test${path}`);
  mockApi({ [DESIGN]: [ok(iepDesign({ plan_status: status }))] });
  session.user = validMe({ permissions: [Permission.USE, Permission.IEP_READ] });
  render(Layout, { children });
  await screen.findByRole("heading", { name: "Alya Putri" });
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-05T03:00:00Z"));
});

afterEach(() => {
  session.user = null;
  goto.mockClear();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the layout of a student", () => {
  it("shows the student once for every tab: the name, the class, the state of the IEP, and the way back", async () => {
    await open(IepPlanStatus.READY);

    expect(screen.getByText("Grade 1 Alpha")).toBeInTheDocument();
    expect(screen.getByText("Ready")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: IepText.BACK })).toHaveAttribute("href", Route.IEP);
    expect(screen.getByText("Tab content")).toBeInTheDocument();
  });

  it("offers Plan, Weekly Evidence and Reports once the IEP is ready, with the plan as the open tab", async () => {
    await open(IepPlanStatus.READY);

    const nav = tabs()!;
    expect(within(nav).getAllByRole("link").map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
      [IepTabLabel.PLAN, iepStudentRoute(IEP_STUDENT_ID)],
      [IepTabLabel.EVIDENCE, iepEvidenceRoute(IEP_STUDENT_ID)],
      [IepTabLabel.REPORTS, iepStudentReportsRoute(IEP_STUDENT_ID)],
    ]);
    expect(within(nav).getByRole("link", { name: IepTabLabel.PLAN })).toHaveAttribute("aria-current", "page");
  });

  it("shows no tabs for a plan that is not ready, because one tab is no choice", async () => {
    await open(IepPlanStatus.DRAFT);
    expect(tabs()).toBeNull();
    expect(screen.getByText("Tab content")).toBeInTheDocument();
  });

  it.each([
    [iepEvidenceRoute(IEP_STUDENT_ID), IepTabLabel.EVIDENCE],
    [iepStudentReportsRoute(IEP_STUDENT_ID), IepTabLabel.REPORTS],
    [`${iepStudentReportsRoute(IEP_STUDENT_ID)}/c4d10000-0000-4000-8000-000000000001`, IepTabLabel.REPORTS],
  ])("keeps the tab of %s lit", async (path, label) => {
    await open(IepPlanStatus.READY, path);

    const current = within(tabs()!).getAllByRole("link").filter((link) => link.getAttribute("aria-current") === "page");
    expect(current.map((link) => link.textContent)).toEqual([label]);
  });

  it("says the IEP cannot be opened for a student out of reach, and shows no tab content", async () => {
    pageState.params = { id: IEP_STUDENT_ID };
    pageState.url = new URL(`http://app.test${iepStudentRoute(IEP_STUDENT_ID)}`);
    mockApi({ [DESIGN]: [{ status: 403, body: { errors: "x" } }] });
    session.user = validMe({ permissions: [Permission.USE, Permission.IEP_READ] });
    render(Layout, { children });

    expect(await screen.findByText(IepText.FAILED_TITLE)).toBeInTheDocument();
    expect(screen.queryByText("Tab content")).toBeNull();
    expect(tabs()).toBeNull();
  });

  it("tries again after a failure", async () => {
    pageState.params = { id: IEP_STUDENT_ID };
    pageState.url = new URL(`http://app.test${iepStudentRoute(IEP_STUDENT_ID)}`);
    mockApi({ [DESIGN]: [{ status: 500, body: {} }, ok(iepDesign())] });
    session.user = validMe({ permissions: [Permission.USE, Permission.IEP_READ] });
    render(Layout, { children });

    await userEvent.click(await screen.findByRole("button", { name: ButtonLabel.TRY_AGAIN }));

    expect(await screen.findByRole("heading", { name: "Alya Putri" })).toBeInTheDocument();
  });

  it("sends someone with no part in the IEP home, and asks the server for nothing", async () => {
    pageState.params = { id: IEP_STUDENT_ID };
    const fetch = mockApi({});
    session.user = validMe({ permissions: [Permission.USE] });
    render(Layout, { children });

    await vi.waitFor(() => expect(goto).toHaveBeenCalledWith(Route.HOME, { replaceState: true }));
    expect(fetch).not.toHaveBeenCalled();
  });
});
