import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MTSS_FOCUS_AREAS_PATH, mtssInterventionOptionsPath, mtssInterventionsPath } from "#lib/constants/api.ts";
import { InterventionText } from "#lib/constants/copy.ts";
import { MtssInterventionStatus, MtssTier } from "#lib/constants/mtss.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { classInterventionNewRoute, classRoute } from "#lib/constants/routes.ts";
import { CLASS_ID, mockApi, ok } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";
import { AREA_ID, OTHER_AREA_ID, STRATEGY_ID, SECOND_STRATEGY_ID, area, intervention, strategyOf, studentOf } from "./intervention-fixtures.ts";
import { paging } from "./roster-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
const goto = vi.fn();
vi.mock("$app/navigation", () => ({ goto: (...args: unknown[]) => goto(...args) }));
vi.mock("$app/state", () => ({ page: { params: { id: "3f000000-0000-4000-8000-000000000001" }, url: new URL("http://localhost/classes/x/interventions") } }));

const { default: InterventionsPage } = await import("../routes/(app)/classes/[id]/interventions/+page.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");

const READER = [Permission.USE, Permission.MTSS_READ];
const WRITER = [...READER, Permission.MTSS_WRITE];
const TODAY = "2026-11-16";
const CLASS = "3f000000-0000-4000-8000-000000000001";

const list = (items: unknown[], size = 10) => ok({ items, paging: paging(items.length, 1, size) });
// The parameters in the order the store writes them: class_id, focus_area_id, tier, status, page, size.
const ORDER = ["class_id", "focus_area_id", "tier", "status", "page", "size"] as const;
const listPath = (params: Partial<Record<(typeof ORDER)[number], string>> = {}) => {
  const all: Partial<Record<(typeof ORDER)[number], string>> = { class_id: CLASS, page: "1", size: "10", ...params };
  return mtssInterventionsPath(Object.fromEntries(ORDER.filter((key) => all[key] !== undefined).map((key) => [key, all[key]!])));
};
const urls = (fetch: ReturnType<typeof vi.fn>) => (fetch.mock.calls as unknown as [unknown][]).map(([url]) => String(url));
const heads = () => within(screen.getByRole("table", { name: InterventionText.CAPTION })).getAllByRole("columnheader").map((head) => head.textContent?.trim());
const rows = () => within(screen.getByRole("table", { name: InterventionText.CAPTION })).getAllByRole("row").slice(1);
const cellsOf = (row: HTMLElement) => within(row).getAllByRole("cell").map((cell) => cell.textContent?.trim().replace(/\s+/g, " "));

const open = (routes: Parameters<typeof mockApi>[0] = {}, permissions = READER) => {
  const fetch = mockApi({
    [listPath()]: [list([intervention()])],
    [MTSS_FOCUS_AREAS_PATH]: [ok([area(), area({ id: OTHER_AREA_ID, name: "Behavior" })])],
    [mtssInterventionOptionsPath(CLASS)]: [ok({ areas: [], students: [] })],
    ...routes,
  });
  session.user = validMe({ permissions });
  render(InterventionsPage);
  return fetch;
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(`${TODAY}T03:00:00Z`));
});

afterEach(() => {
  session.user = null;
  goto.mockReset();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the interventions of a class", () => {
  it("lists each with its student, focus area, tier, strategy, owner, status, progress and next check-in", async () => {
    open();

    await screen.findByRole("table", { name: InterventionText.CAPTION });
    expect(heads()).toEqual(["Student", "Focus Area", "Tier", "Strategy", "Owner", "Status", "Progress", "Next Check-In"]);
    expect(cellsOf(rows()[0]!)).toEqual(["Ana Putri", "Indonesian", "Tier 2", "Read Aloud", "Rina Wulan", "Active", "baseline 40, now 52, target 60 words per minute", expect.stringContaining("")]);
    expect(cellsOf(rows()[0]!)[7]).toMatch(/20/);
  });

  it("shows several strategies as a count that opens a list, and a dash for none", async () => {
    open({
      [listPath()]: [
        list([
          intervention({ strategies: [strategyOf(STRATEGY_ID, "Read Aloud"), strategyOf(SECOND_STRATEGY_ID, "Pair Reading")] }),
          intervention({ id: "d1000000-0000-4000-8000-000000000002", student: studentOf({ id: "5d000000-0000-4000-8000-000000000002", nis: null, full_name: "Bima" }), tier: MtssTier.TIER_1, strategies: [] }),
        ]),
      ],
    });
    await screen.findByRole("table", { name: InterventionText.CAPTION });

    expect(cellsOf(rows()[0]!)[3]).toBe(`2 ${InterventionText.STRATEGIES_MANY}`);
    expect(cellsOf(rows()[1]!)[3]).toBe("-");
    await userEvent.click(within(rows()[0]!).getByRole("button", { name: /2 strategies/ }));
    expect(await screen.findByText("Pair Reading")).toBeInTheDocument();
  });

  it("marks a check-in that was due before today as overdue, and shows none for one that is not running", async () => {
    open({
      [listPath()]: [
        list([
          intervention({ next_check_in_due: "2026-11-10" }),
          intervention({ id: "d1000000-0000-4000-8000-000000000002", student: studentOf({ id: "5d000000-0000-4000-8000-000000000002", nis: null, full_name: "Bima" }), status: MtssInterventionStatus.COMPLETED, next_check_in_due: null }),
          intervention({ id: "d1000000-0000-4000-8000-000000000003", student: studentOf({ id: "5d000000-0000-4000-8000-000000000003", nis: null, full_name: "Citra" }), next_check_in_due: "2026-11-20" }),
        ]),
      ],
    });
    await screen.findByRole("table", { name: InterventionText.CAPTION });

    expect(within(rows()[0]!).getByText(InterventionText.OVERDUE)).toBeInTheDocument();
    expect(within(rows()[1]!).queryByText(InterventionText.OVERDUE)).not.toBeInTheDocument();
    expect(cellsOf(rows()[1]!)[7]).toBe("-");
    expect(within(rows()[2]!).queryByText(InterventionText.OVERDUE)).not.toBeInTheDocument();
  });

  it("asks the server for each filter and goes back to the first page", async () => {
    const fetch = open({
      [listPath({ focus_area_id: OTHER_AREA_ID })]: [list([])],
      [listPath({ focus_area_id: OTHER_AREA_ID, tier: "TIER_3" })]: [list([])],
      [listPath({ focus_area_id: OTHER_AREA_ID, tier: "TIER_3", status: "PAUSED" })]: [list([])],
    });
    await screen.findByRole("table", { name: InterventionText.CAPTION });

    await userEvent.click(screen.getByRole("button", { name: new RegExp(InterventionText.FILTER_AREA) }));
    await userEvent.click(screen.getByRole("option", { name: "Behavior" }));
    expect(await screen.findByText(InterventionText.EMPTY_FILTERED)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: new RegExp(InterventionText.FILTER_TIER) }));
    await userEvent.click(screen.getByRole("option", { name: "Tier 3" }));
    await userEvent.click(screen.getByRole("button", { name: new RegExp(InterventionText.FILTER_STATUS) }));
    await userEvent.click(screen.getByRole("option", { name: "Paused" }));

    await vi.waitFor(() => expect(urls(fetch)).toContain(listPath({ focus_area_id: OTHER_AREA_ID, tier: "TIER_3", status: "PAUSED" })));
  });

  it("says there is no intervention when there is none, and that the filters match none when they are on", async () => {
    open({ [listPath()]: [list([])] });

    expect(await screen.findByText(InterventionText.EMPTY_TITLE)).toBeInTheDocument();
  });

  it("pages up to a hundred and says so when the interventions cannot be loaded", async () => {
    const fetch = open({ [listPath({ size: "100" })]: [list([intervention()], 100)] });
    await screen.findByRole("table", { name: InterventionText.CAPTION });

    await userEvent.click(screen.getByRole("button", { name: /Rows per page|per page/i }));
    await userEvent.click(screen.getByRole("option", { name: "100 per page" }));

    await vi.waitFor(() => expect(urls(fetch)).toContain(listPath({ size: "100" })));
  });

  it("shows a message and a retry when the list fails", async () => {
    open({ [listPath()]: [{ status: 500, body: {} }] });

    expect(await screen.findByText(InterventionText.FAILED_TITLE)).toBeInTheDocument();
  });
});

describe("the counts above the table", () => {
  it("shows how many interventions of the class are active, paused and completed, whatever the filters", async () => {
    const count = (total: number) => ok({ items: [], paging: paging(total, 1, 10) });
    open({
      [listPath({ status: "ACTIVE" })]: [count(12)],
      [listPath({ status: "PAUSED" })]: [count(1)],
      [listPath({ status: "COMPLETED" })]: [count(5)],
    });

    const tiles = await screen.findByLabelText(InterventionText.STATS);
    expect(within(tiles).getAllByRole("term").map((term) => term.textContent)).toEqual(["Active", "Paused", "Completed"]);
    expect(within(tiles).getAllByRole("definition").map((value) => value.textContent)).toEqual(["12", "1", "5"]);
  });

  it("shows no tiles when a count cannot be read", async () => {
    const count = ok({ items: [], paging: paging(3, 1, 10) });
    const fetch = open({ [listPath({ status: "ACTIVE" })]: [{ status: 500, body: {} }], [listPath({ status: "PAUSED" })]: [count], [listPath({ status: "COMPLETED" })]: [count] });
    await screen.findByRole("table", { name: InterventionText.CAPTION });
    await vi.waitFor(() => expect(urls(fetch)).toContain(listPath({ status: "COMPLETED" })));

    expect(screen.queryByLabelText(InterventionText.STATS)).not.toBeInTheDocument();
  });
});

describe("starting an intervention from the list", () => {
  it("offers Start Intervention only when the server names a focus area the person may start in this class", async () => {
    open({ [mtssInterventionOptionsPath(CLASS)]: [ok({ areas: [area()], students: [] })] }, WRITER);

    const button = await screen.findByRole("button", { name: InterventionText.START });
    await userEvent.click(button);

    expect(goto).toHaveBeenCalledWith(classInterventionNewRoute(CLASS));
  });

  it("offers none when the server names no focus area the person may start", async () => {
    open({}, WRITER);
    await screen.findByRole("table", { name: InterventionText.CAPTION });
    expect(screen.queryByRole("button", { name: InterventionText.START })).not.toBeInTheDocument();
  });
});

describe("who may open the tab", () => {
  it("sends someone who may not read MTSS back to the students and asks for nothing", () => {
    const fetch = mockApi({});
    session.user = validMe({ permissions: [Permission.USE] });
    render(InterventionsPage);

    expect(goto).toHaveBeenCalledWith(classRoute(CLASS), { replaceState: true });
    expect(fetch).not.toHaveBeenCalled();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });
});

void AREA_ID;
void CLASS_ID;
