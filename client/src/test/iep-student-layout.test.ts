import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { createRawSnippet } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { iepEvidenceWeeksPath, iepStudentPath, iepStudentReportsPath } from "#lib/constants/api.ts";
import { ButtonLabel, IepStepText, IepTabLabel, IepText } from "#lib/constants/copy.ts";
import { LIMITS } from "#lib/constants/limits.ts";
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
const { IepDesignState } = await import("#lib/stores/iep-design.svelte.ts");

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

  it("offers Plan, Weekly Evidence and Reports once the IEP is ready, with the plan as the open step", async () => {
    await open(IepPlanStatus.READY);

    const nav = tabs()!;
    expect(within(nav).getAllByRole("link").map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
      [IepTabLabel.PLAN, iepStudentRoute(IEP_STUDENT_ID)],
      [IepTabLabel.EVIDENCE, iepEvidenceRoute(IEP_STUDENT_ID)],
      [IepTabLabel.REPORTS, iepStudentReportsRoute(IEP_STUDENT_ID)],
    ]);
    expect(within(nav).getByRole("link", { name: IepTabLabel.PLAN })).toHaveAttribute("aria-current", "step");
  });

  it("shows all three steps for a plan that is not ready, with the two that wait locked and saying why", async () => {
    await open(IepPlanStatus.DRAFT);

    const nav = tabs()!;
    expect(within(nav).getAllByRole("link").map((link) => link.textContent)).toEqual([IepTabLabel.PLAN]);
    expect(within(nav).getByText(IepTabLabel.EVIDENCE)).toHaveAttribute("aria-disabled", "true");
    expect(within(nav).getByText(IepTabLabel.REPORTS)).toHaveAttribute("aria-disabled", "true");
    expect(within(nav).getAllByText(IepStepText.LOCKED_PLAN)).toHaveLength(2);
    expect(screen.getByText("Tab content")).toBeInTheDocument();
  });

  it("says what to do next on the plan", async () => {
    await open(IepPlanStatus.DRAFT);

    expect(screen.getByRole("status")).toHaveTextContent(/Mark the plan ready|Give an active goal|Add the first goal|Ask the SE coordinator|Every goal is achieved/);
  });

  it("sends a locked address back to the plan, without showing its content", async () => {
    await open(IepPlanStatus.DRAFT, iepEvidenceRoute(IEP_STUDENT_ID));

    await vi.waitFor(() => expect(goto).toHaveBeenCalledWith(iepStudentRoute(IEP_STUDENT_ID), { replaceState: true }));
    expect(screen.queryByText("Tab content")).toBeNull();
  });

  it("points a ready plan with no evidence to Weekly Evidence, and later to Reports", async () => {
    pageState.params = { id: IEP_STUDENT_ID };
    pageState.url = new URL(`http://app.test${iepStudentRoute(IEP_STUDENT_ID)}`);
    mockApi({ [DESIGN]: [ok(iepDesign({ plan_status: IepPlanStatus.READY }))], [iepEvidenceWeeksPath(IEP_STUDENT_ID, { size: String(LIMITS.IEP_WEEKS_SIZE_MAX) })]: [ok({ items: [], paging: { page: 1, size: 52, total: 0, total_pages: 0 } })] });
    session.user = validMe({ permissions: [Permission.USE, Permission.IEP_READ] });
    render(Layout, { children });

    const hint = await screen.findByText(IepStepText.NEXT_EVIDENCE);
    expect(hint.parentElement!.querySelector("a")).toHaveAttribute("href", iepEvidenceRoute(IEP_STUDENT_ID));
  });

  it("points to Reports once a week of evidence was submitted", async () => {
    pageState.params = { id: IEP_STUDENT_ID };
    pageState.url = new URL(`http://app.test${iepStudentRoute(IEP_STUDENT_ID)}`);
    const week = { week_starting: "2026-10-26", state: "SUBMITTED", version: 2, entry_count: 1, submitted_at: "2026-11-01T03:00:00.000Z" };
    mockApi({ [DESIGN]: [ok(iepDesign({ plan_status: IepPlanStatus.READY }))], [iepEvidenceWeeksPath(IEP_STUDENT_ID, { size: String(LIMITS.IEP_WEEKS_SIZE_MAX) })]: [ok({ items: [week], paging: { page: 1, size: 52, total: 1, total_pages: 1 } })] });
    session.user = validMe({ permissions: [Permission.USE, Permission.IEP_READ] });
    render(Layout, { children });

    const hint = await screen.findByText(IepStepText.NEXT_REPORT);
    expect(hint.parentElement!.querySelector("a")).toHaveAttribute("href", iepStudentReportsRoute(IEP_STUDENT_ID));
  });

  it.each([
    [iepEvidenceRoute(IEP_STUDENT_ID), IepTabLabel.EVIDENCE],
    [iepStudentReportsRoute(IEP_STUDENT_ID), IepTabLabel.REPORTS],
    [`${iepStudentReportsRoute(IEP_STUDENT_ID)}/c4d10000-0000-4000-8000-000000000001`, IepTabLabel.REPORTS],
  ])("keeps the step of %s lit", async (path, label) => {
    await open(IepPlanStatus.READY, path);

    const current = within(tabs()!).getAllByRole("link").filter((link) => link.getAttribute("aria-current") === "step");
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

describe("the progress of a student", () => {
  const WEEKS = iepEvidenceWeeksPath(IEP_STUDENT_ID, { size: String(LIMITS.IEP_WEEKS_SIZE_MAX) });
  const weeks = (states: string[]) => ok({ items: states.map((state, index) => ({ week_starting: `2026-10-${String(5 + index * 7).padStart(2, "0")}`, state, version: 1, entry_count: 1, submitted_at: null })), paging: { page: 1, size: 52, total: states.length, total_pages: 1 } });
  const REPORTS = iepStudentReportsPath(IEP_STUDENT_ID, { size: "1" });
  const reportsOf = (total: number) => ok({ items: [], paging: { page: 1, size: 1, total, total_pages: total } });
  const load = async (status: IepPlanStatus, weeksReply = weeks([]), total = 0) => {
    mockApi({ [DESIGN]: [ok(iepDesign({ plan_status: status }))], [WEEKS]: [weeksReply], [REPORTS]: [reportsOf(total)] });
    const state = new IepDesignState(IEP_STUDENT_ID, () => "2026-11-05");
    await state.load();
    return state;
  };

  it("counts only the weeks that were submitted", async () => {
    const state = await load(IepPlanStatus.READY, weeks(["SUBMITTED", "DRAFT", "SUBMITTED"]));

    expect(state.submittedWeeks).toBe(2);
    expect(state.noEvidenceYet).toBe(false);
  });

  it("knows a ready plan has no evidence yet, and does not guess when it cannot ask", async () => {
    expect((await load(IepPlanStatus.READY)).noEvidenceYet).toBe(true);
    const failed = await load(IepPlanStatus.READY, { status: 500, body: {} });
    expect(failed.submittedWeeks).toBeNull();
    expect(failed.noEvidenceYet).toBe(false);
  });

  it("does not ask about evidence for a plan that is not ready", async () => {
    const fetch = mockApi({ [DESIGN]: [ok(iepDesign({ plan_status: IepPlanStatus.DRAFT }))] });
    const state = new IepDesignState(IEP_STUDENT_ID, () => "2026-11-05");

    await state.load();

    expect(state.submittedWeeks).toBeNull();
    expect(fetch.mock.calls.some(([url]) => String(url).includes("/evidence"))).toBe(false);
  });

  it("counts the reports that were made, approved or not", async () => {
    expect((await load(IepPlanStatus.READY, weeks(["SUBMITTED"]), 3)).reportCount).toBe(3);
    expect((await load(IepPlanStatus.READY)).reportCount).toBe(0);
  });
});

