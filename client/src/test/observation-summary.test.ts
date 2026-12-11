import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LoadStatus } from "#lib/constants/academic.ts";
import { ApiPath, attendanceOverviewPath } from "#lib/constants/api.ts";
import { ButtonLabel, ObservationSummaryText } from "#lib/constants/copy.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { summaryIsEmpty, summaryTiles } from "#lib/utils/observation-summary.ts";
import { mockApi, ok, validAcademicYear } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";
import { observationSummary } from "./observation-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto: vi.fn() }));

const { default: HomePage } = await import("../routes/(app)/+page.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");
const { holidays } = await import("#lib/stores/holidays.svelte.ts");

const TODAY = "2026-11-02";
const COORDINATOR = [Permission.USE, Permission.OBSERVATION_READ, Permission.OBSERVATION_MANAGE];
const TEACHER = [Permission.USE, Permission.OBSERVATION_READ, Permission.OBSERVATION_RECORD];

const routes = (extra: Parameters<typeof mockApi>[0] = {}) => ({
  [ApiPath.ACADEMIC_YEARS]: [ok([validAcademicYear()])],
  [ApiPath.CLASSES]: [ok([])],
  [ApiPath.MY_TEACHING_ASSIGNMENTS]: [ok([])],
  [ApiPath.MY_SUPPORT_STUDENTS]: [ok([])],
  [attendanceOverviewPath(TODAY, TODAY)]: [ok({ from: TODAY, to: TODAY, school_days: 1, classes: [], summary: { student_count: 0, totals: {}, attendance_rate: null }, scope: { classes: 0, students: 0, homeroom_teachers: null, se_teachers: null }, daily: [] })],
  ...extra,
});

const renderAs = (permissions: string[]) => {
  session.user = validMe({ permissions });
  holidays.set([]);
  return render(HomePage);
};
const block = () => screen.findByRole("region", { name: ObservationSummaryText.TITLE });
const requested = (fetch: ReturnType<typeof vi.fn>, part: string) => fetch.mock.calls.map(([input]) => String(input)).filter((url) => url.includes(part));

describe("observation summary helpers", () => {
  it("turns the numbers into tiles, with the status counts under their own names", () => {
    expect(summaryTiles(observationSummary()).map((tile) => [tile.label, tile.value])).toEqual([
      [ObservationSummaryText.WAITING, "3"],
      [ObservationSummaryText.IN_PROGRESS, "2"],
      [ObservationSummaryText.OVERDUE, "2"],
      [ObservationSummaryText.COMPLETED, "5"],
      [ObservationSummaryText.DUE_THIS_WEEK, "4"],
      [ObservationSummaryText.WITHOUT_ASSIGNMENT, "6"],
    ]);
  });

  it("is empty only when there is no observation of any kind and nobody waiting for one", () => {
    const none = { PENDING: 0, IN_PROGRESS: 0, COMPLETED: 0, CANCELLED: 0 };

    expect(summaryIsEmpty(observationSummary({ by_status: none, students_without_assignment: 0 }))).toBe(true);
    expect(summaryIsEmpty(observationSummary({ by_status: none, students_without_assignment: 1 }))).toBe(false);
    expect(summaryIsEmpty(observationSummary({ by_status: { ...none, CANCELLED: 1 }, students_without_assignment: 0 }))).toBe(false);
  });

});

describe("the observation summary state", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("keeps the numbers it has when a refresh fails, and shows the failure only when there is nothing", async () => {
    const { ObservationSummaryState } = await import("#lib/stores/observation-summary.svelte.ts");
    mockApi({ [ApiPath.OBSERVATION_SUMMARY]: [ok(observationSummary()), { status: 503 }] });
    const state = new ObservationSummaryState();

    await state.load();
    expect(state.status).toBe(LoadStatus.OK);
    await state.load();

    expect(state.data?.overdue).toBe(2);
    expect(state.tiles).toHaveLength(6);
  });

  it("starts as loading, and is unavailable when the first answer fails", async () => {
    const { ObservationSummaryState } = await import("#lib/stores/observation-summary.svelte.ts");
    mockApi({ [ApiPath.OBSERVATION_SUMMARY]: [{ status: 503 }] });
    const state = new ObservationSummaryState();
    expect(state.status).toBe(LoadStatus.LOADING);

    await state.load();

    expect(state.status).toBe(LoadStatus.UNAVAILABLE);
    expect(state.data).toBeNull();
    expect(state.empty).toBe(false);
  });

  it("ignores an older answer that arrives after a newer one", async () => {
    const { ObservationSummaryState } = await import("#lib/stores/observation-summary.svelte.ts");
    const replies = [observationSummary({ overdue: 9 }), observationSummary({ overdue: 1 })];
    const resolvers: ((response: Response) => void)[] = [];
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>((resolve) => resolvers.push(resolve))));
    const state = new ObservationSummaryState();

    const older = state.load();
    const newer = state.load();
    resolvers[1]!(new Response(JSON.stringify({ data: replies[1] }), { status: 200 }));
    await newer;
    resolvers[0]!(new Response(JSON.stringify({ data: replies[0] }), { status: 200 }));
    await older;

    expect(state.data?.overdue).toBe(1);
  });
});

describe("observation summary on the home page", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(`${TODAY}T03:00:00Z`));
  });

  afterEach(() => {
    session.user = null;
    holidays.reset();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("shows a coordinator aggregate tiles without a teacher table", async () => {
    mockApi(routes({ [ApiPath.OBSERVATION_SUMMARY]: [ok(observationSummary())] }));
    renderAs(COORDINATOR);

    const region = await block();
    await within(region).findByText(`4 ${ObservationSummaryText.DUE_NOTE} · 6 ${ObservationSummaryText.WITHOUT_NOTE}`);
    const counts = within(region).getAllByRole("definition").map((item) => item.textContent);
    expect(counts).toEqual(["3", "2", "2", "5"]);
    expect(within(region).queryByRole("table")).toBeNull();
    expect(within(region).queryByRole("link")).toBeNull();
  });

  it("says so when there is nothing yet", async () => {
    const none = { PENDING: 0, IN_PROGRESS: 0, COMPLETED: 0, CANCELLED: 0 };
    mockApi(routes({ [ApiPath.OBSERVATION_SUMMARY]: [ok(observationSummary({ by_status: none, students_without_assignment: 0, overdue: 0, due_this_week: 0 }))] }));
    renderAs(COORDINATOR);

    expect(await screen.findByText(ObservationSummaryText.EMPTY)).toBeInTheDocument();
  });

  it("tries again after a failure, and a failure does not hide the rest of the page", async () => {
    const fetch = mockApi(routes({ [ApiPath.OBSERVATION_SUMMARY]: [{ status: 503 }, ok(observationSummary())] }));
    renderAs(COORDINATOR);

    await screen.findByText(ObservationSummaryText.FAILED_TITLE);
    expect(screen.getByRole("heading", { name: ObservationSummaryText.TITLE })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: ButtonLabel.TRY_AGAIN }));

    expect(await screen.findByText(new RegExp(ObservationSummaryText.WITHOUT_NOTE))).toBeInTheDocument();
    expect(requested(fetch, ApiPath.OBSERVATION_SUMMARY)).toHaveLength(2);
  });

  it("is not shown to a teacher who only records, and the server is not asked", async () => {
    const fetch = mockApi(routes({ [ApiPath.OBSERVATION_SUMMARY]: [ok(observationSummary())] }));
    renderAs(TEACHER);

    expect(screen.queryByRole("region", { name: ObservationSummaryText.TITLE })).toBeNull();
    expect(requested(fetch, ApiPath.OBSERVATION_SUMMARY)).toHaveLength(0);
  });

  it("is not shown to an attendance manager without observation rights", async () => {
    const fetch = mockApi(routes());
    renderAs([Permission.USE, Permission.ATTENDANCE_READ, Permission.ATTENDANCE_MANAGE]);

    await vi.waitFor(() => expect(requested(fetch, ApiPath.ACADEMIC_YEARS).length).toBeGreaterThan(0));
    expect(requested(fetch, ApiPath.OBSERVATION_SUMMARY)).toHaveLength(0);
  });
});
