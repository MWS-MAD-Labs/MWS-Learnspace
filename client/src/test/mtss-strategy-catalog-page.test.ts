import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MTSS_FOCUS_AREAS_PATH, MTSS_STRATEGIES_PATH, mtssStrategiesPath, mtssStrategyActivePath, mtssStrategyPath } from "#lib/constants/api.ts";
import { CatalogText, StrategyCatalogText } from "#lib/constants/copy.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";
import { AREA_ID, OTHER_AREA_ID, STRATEGY_ID, SECOND_STRATEGY_ID, area, catalogStrategy } from "./intervention-fixtures.ts";
import { paging } from "./roster-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));

const { default: StrategiesPage } = await import("../routes/(app)/mtss-catalog/strategies/+page.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");

const MANAGER = ["learnspace.use", "learnspace.mtss.read", "learnspace.mtss.write", "learnspace.mtss.manage"];
const list = (items: unknown[]) => ok({ items, paging: paging(items.length, 1, 10) });
// The parameters in the order the store writes them: focus_area_id, tier, is_active, search, page, size.
const listPath = (params: Record<string, string> = {}) => {
  const all: Record<string, string> = { is_active: "true", page: "1", size: "10", ...params };
  return mtssStrategiesPath(Object.fromEntries(["focus_area_id", "tier", "is_active", "search", "page", "size"].filter((key) => all[key] !== undefined).map((key) => [key, all[key]!])));
};
const calls = (fetch: ReturnType<typeof vi.fn>, method: string) => (fetch.mock.calls as unknown as [unknown, RequestInit | undefined][]).filter(([, init]) => init?.method === method).map(([url, init]) => ({ url: String(url), body: JSON.parse(String(init!.body)) }));
const urls = (fetch: ReturnType<typeof vi.fn>) => (fetch.mock.calls as unknown as [unknown][]).map(([url]) => String(url));
const rows = () => within(screen.getByRole("table", { name: StrategyCatalogText.CAPTION })).getAllByRole("row").slice(1);
const cells = (row: HTMLElement) => within(row).getAllByRole("cell").map((cell) => cell.textContent?.trim().replace(/\s+/g, " "));
const dialog = () => within(screen.getByRole("dialog"));

const open = (routes: Parameters<typeof mockApi>[0] = {}) => {
  const fetch = mockApi({
    [listPath()]: [list([catalogStrategy(), catalogStrategy({ id: SECOND_STRATEGY_ID, name: "Word Cards", tiers: [MtssTierOne], focus_areas: [{ id: AREA_ID, name: "Indonesian" }, { id: OTHER_AREA_ID, name: "English" }], duration_minutes: null, group_friendly: false, created_by: null })])],
    [MTSS_FOCUS_AREAS_PATH]: [ok([area(), area({ id: OTHER_AREA_ID, name: "English" })])],
    ...routes,
  });
  session.user = validMe({ permissions: MANAGER });
  render(StrategiesPage);
  return fetch;
};
const MtssTierOne = "TIER_1" as never;

afterEach(() => {
  session.user = null;
  toast.clear();
  confirm.request?.resolve(false);
  vi.unstubAllGlobals();
});

describe("the strategies of the catalog", () => {
  it("lists each with its focus areas, tiers, minutes, format, status and who made it", async () => {
    open();
    await screen.findByRole("table", { name: StrategyCatalogText.CAPTION });

    expect(cells(rows()[0]!).slice(0, 7)).toEqual(["Read Aloud", "Indonesian", "2 tiers", "15 minutes", "Group", "Active", "Manager One"]);
    expect(cells(rows()[1]!).slice(0, 7)).toEqual(["Word Cards", "2 focus areas", "Tier 1", "-", "Individual", "Active", "System"]);
  });

  it("opens the focus areas of a strategy as a list when there are several", async () => {
    open();
    await screen.findByRole("table", { name: StrategyCatalogText.CAPTION });

    await userEvent.click(within(rows()[1]!).getByRole("button", { name: "2 focus areas" }));

    expect(await screen.findByText("English")).toBeInTheDocument();
  });

  it("asks the server for the search and each filter, and goes back to the first page", async () => {
    const fetch = open({
      [listPath({ search: "echo" })]: [list([])],
      [listPath({ focus_area_id: OTHER_AREA_ID, search: "echo" })]: [list([])],
      [listPath({ focus_area_id: OTHER_AREA_ID, tier: "TIER_3", search: "echo" })]: [list([])],
    });
    await screen.findByRole("table", { name: StrategyCatalogText.CAPTION });

    await userEvent.type(screen.getByPlaceholderText(StrategyCatalogText.SEARCH_PLACEHOLDER), "echo{Enter}");
    expect(await screen.findByText(CatalogText.EMPTY_FILTERED)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: new RegExp(StrategyCatalogText.FILTER_AREA) }));
    await userEvent.click(screen.getByRole("option", { name: "English" }));
    await userEvent.click(screen.getByRole("button", { name: new RegExp(StrategyCatalogText.FILTER_TIER) }));
    await userEvent.click(screen.getByRole("option", { name: "Tier 3" }));

    await vi.waitFor(() => expect(urls(fetch)).toContain(listPath({ focus_area_id: OTHER_AREA_ID, tier: "TIER_3", search: "echo" })));
  });

  it("says there is no strategy when there is none, and offers a retry when they cannot be read", async () => {
    open({ [listPath()]: [list([])] });
    expect(await screen.findByText(StrategyCatalogText.EMPTY_TITLE)).toBeInTheDocument();
  });

  it("offers a retry when the strategies cannot be read", async () => {
    open({ [listPath()]: [{ status: 500, body: {} }] });

    expect(await screen.findByText(CatalogText.FAILED_TITLE)).toBeInTheDocument();
  });
});

describe("adding a strategy", () => {
  const openForm = async () => {
    await userEvent.click(await screen.findByRole("button", { name: StrategyCatalogText.ADD }));
    return dialog();
  };
  const fillWhole = async (form: ReturnType<typeof dialog>) => {
    await userEvent.type(form.getByLabelText(/^Strategy Name/), "Echo Reading");
    await userEvent.type(form.getByLabelText(/^Overview/), "Repeat after the teacher.");
    await userEvent.type(form.getByLabelText(/^How It Works/), "The teacher reads and the student repeats.");
    await userEvent.click(form.getByRole("checkbox", { name: "Tier 2" }));
    await userEvent.click(form.getByRole("button", { name: new RegExp(StrategyCatalogText.FORM_FOCUS_AREAS) }));
    await userEvent.click(await screen.findByRole("option", { name: "Indonesian" }));
    await userEvent.keyboard("{Escape}");
  };

  it("asks a name, an overview, how it works, a tier and a focus area, and keeps Save off until all are there", async () => {
    open();
    const form = await openForm();
    expect(form.getByRole("button", { name: StrategyCatalogText.SAVE })).toBeDisabled();

    await userEvent.type(form.getByLabelText(/^Strategy Name/), "Echo Reading");
    await userEvent.type(form.getByLabelText(/^Overview/), "Repeat.");
    await userEvent.type(form.getByLabelText(/^How It Works/), "Read and repeat.");
    expect(form.getByRole("button", { name: StrategyCatalogText.SAVE })).toBeDisabled();
    await userEvent.click(form.getByRole("checkbox", { name: "Tier 2" }));
    expect(form.getByRole("button", { name: StrategyCatalogText.SAVE })).toBeDisabled();
  });

  it("points at minutes that do not fit as soon as they are typed", async () => {
    open();
    const form = await openForm();

    await userEvent.type(form.getByLabelText(StrategyCatalogText.FORM_DURATION), "2");

    expect(await form.findByText(StrategyCatalogText.ERROR_DURATION)).toBeInTheDocument();
    expect(form.getByRole("button", { name: StrategyCatalogText.SAVE })).toBeDisabled();
  });

  it("sends the strategy, saves it, and reads the list again", async () => {
    const saved = catalogStrategy({ id: "c1000000-0000-4000-8000-000000000009", name: "Echo Reading" });
    const fetch = open({ [MTSS_STRATEGIES_PATH]: [{ status: 201, body: { data: saved } }], [listPath()]: [list([catalogStrategy()]), list([catalogStrategy(), saved])] });
    const form = await openForm();
    await fillWhole(form);
    await userEvent.type(form.getByLabelText(new RegExp(`^${StrategyCatalogText.FORM_DURATION}`)), "20");
    await userEvent.type(form.getByLabelText(`${StrategyCatalogText.FORM_TAGS} Point 1`), "Reading");

    await userEvent.click(form.getByRole("button", { name: StrategyCatalogText.SAVE }));

    await vi.waitFor(() => expect(calls(fetch, "POST")).toHaveLength(1));
    expect(calls(fetch, "POST")[0]!.body).toEqual({
      name: "Echo Reading",
      overview: "Repeat after the teacher.",
      how_it_works: "The teacher reads and the student repeats.",
      tiers: ["TIER_2"],
      focus_area_ids: [AREA_ID],
      best_for: [],
      steps: [],
      materials: [],
      duration_minutes: 20,
      group_friendly: false,
      tags: ["reading"],
    });
    await vi.waitFor(() => expect(toast.items.map((item) => item.message)).toContain(StrategyCatalogText.STORED));
    expect(await screen.findByText("Echo Reading")).toBeInTheDocument();
  });

  it("shows the reason of the server and keeps the form when the name is taken", async () => {
    open({ [MTSS_STRATEGIES_PATH]: [{ status: 409, body: { errors: "A strategy with this name already exists" } }] });
    const form = await openForm();
    await fillWhole(form);

    await userEvent.click(form.getByRole("button", { name: StrategyCatalogText.SAVE }));

    expect(await form.findByRole("alert")).toHaveTextContent("A strategy with this name already exists");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
});

describe("changing, retiring and restoring a strategy", () => {
  it("opens a strategy as it is, keeps Save off until something differs, and sends the version", async () => {
    const fetch = open({ [mtssStrategyPath(STRATEGY_ID)]: [ok(catalogStrategy({ name: "Read Together", version: 2 }))] });
    await userEvent.click(await screen.findByRole("button", { name: "Strategy Actions: Read Aloud" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Edit Strategy" }));
    const form = dialog();

    expect(form.getByLabelText(/^Strategy Name/)).toHaveValue("Read Aloud");
    expect(form.getByRole("checkbox", { name: "Tier 1" })).toBeChecked();
    expect(form.getByRole("button", { name: StrategyCatalogText.SAVE })).toBeDisabled();
    await userEvent.clear(form.getByLabelText(/^Strategy Name/));
    await userEvent.type(form.getByLabelText(/^Strategy Name/), "Read Together");
    await userEvent.click(form.getByRole("button", { name: StrategyCatalogText.SAVE }));

    await vi.waitFor(() => expect(calls(fetch, "PUT")).toHaveLength(1));
    expect(calls(fetch, "PUT")[0]!.body).toMatchObject({ name: "Read Together", focus_area_ids: [AREA_ID], steps: ["Choose a short text", "Read it in turns"], tags: ["reading"], expected_version: 1 });
  });

  it("asks before retiring, and retires with the version when confirmed", async () => {
    const fetch = open({ [mtssStrategyActivePath(STRATEGY_ID)]: [ok(catalogStrategy({ is_active: false, version: 2 }))] });
    await userEvent.click(await screen.findByRole("button", { name: "Strategy Actions: Read Aloud" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Retire" }));
    expect(confirm.request?.title).toBe(StrategyCatalogText.RETIRE_TITLE);
    expect(calls(fetch, "PUT")).toHaveLength(0);

    confirm.answer(true);

    await vi.waitFor(() => expect(calls(fetch, "PUT")).toHaveLength(1));
    expect(calls(fetch, "PUT")[0]!.body).toEqual({ is_active: false, expected_version: 1 });
  });

  it("does not retire when the question is declined", async () => {
    const fetch = open();
    await userEvent.click(await screen.findByRole("button", { name: "Strategy Actions: Read Aloud" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Retire" }));

    confirm.answer(false);

    await vi.waitFor(() => expect(confirm.request).toBeNull());
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(calls(fetch, "PUT")).toHaveLength(0);
  });

  it("restores a retired strategy without asking", async () => {
    const fetch = open({ [listPath()]: [list([catalogStrategy({ is_active: false })])], [mtssStrategyActivePath(STRATEGY_ID)]: [ok(catalogStrategy())] });
    await userEvent.click(await screen.findByRole("button", { name: "Strategy Actions: Read Aloud" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Restore" }));

    await vi.waitFor(() => expect(calls(fetch, "PUT")).toHaveLength(1));
    expect(calls(fetch, "PUT")[0]!.body).toEqual({ is_active: true, expected_version: 1 });
    expect(confirm.request).toBeNull();
  });
});
