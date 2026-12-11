import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MTSS_FOCUS_AREAS_PATH, MTSS_GOAL_TEMPLATES_PATH, mtssGoalTemplateActivePath, mtssGoalTemplatePath, mtssGoalTemplatesPath } from "#lib/constants/api.ts";
import { CatalogText, GoalCatalogText } from "#lib/constants/copy.ts";
import { MtssTier } from "#lib/constants/mtss.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";
import { AREA_ID, OTHER_AREA_ID, area, goal, levelGoal } from "./intervention-fixtures.ts";
import { paging } from "./roster-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));

const { default: GoalsPage } = await import("../routes/(app)/mtss-catalog/goals/+page.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");

const MANAGER = ["learnspace.use", "learnspace.mtss.read", "learnspace.mtss.write", "learnspace.mtss.manage"];
const list = (items: unknown[], size = 10) => ok({ items, paging: paging(items.length, 1, size) });
// The parameters in the order the store writes them: focus_area_id, tier, is_active, page, size.
const listPath = (params: Record<string, string> = {}) => {
  const all: Record<string, string> = { is_active: "true", page: "1", size: "10", ...params };
  return mtssGoalTemplatesPath(Object.fromEntries(["focus_area_id", "tier", "is_active", "page", "size"].filter((key) => all[key] !== undefined).map((key) => [key, all[key]!])));
};
const calls = (fetch: ReturnType<typeof vi.fn>, method: string) => (fetch.mock.calls as unknown as [unknown, RequestInit | undefined][]).filter(([, init]) => init?.method === method).map(([url, init]) => ({ url: String(url), body: JSON.parse(String(init!.body)) }));
const urls = (fetch: ReturnType<typeof vi.fn>) => (fetch.mock.calls as unknown as [unknown][]).map(([url]) => String(url));
const rows = () => within(screen.getByRole("table", { name: GoalCatalogText.CAPTION })).getAllByRole("row").slice(1);
const cells = (row: HTMLElement) => within(row).getAllByRole("cell").map((cell) => cell.textContent?.trim().replace(/\s+/g, " "));
const dialog = () => within(screen.getByRole("dialog"));

const open = (routes: Parameters<typeof mockApi>[0] = {}) => {
  const fetch = mockApi({
    [listPath()]: [list([goal({ tiers: [MtssTier.TIER_2] }), levelGoal({ tiers: [MtssTier.TIER_1, MtssTier.TIER_2] })])],
    [MTSS_FOCUS_AREAS_PATH]: [ok([area(), area({ id: OTHER_AREA_ID, name: "Behavior" })])],
    ...routes,
  });
  session.user = validMe({ permissions: MANAGER });
  render(GoalsPage);
  return fetch;
};

afterEach(() => {
  session.user = null;
  toast.clear();
  confirm.request?.resolve(false);
  vi.unstubAllGlobals();
});

describe("the goals of the catalog", () => {
  it("lists each with its focus area, tiers, how it is measured, criteria, status and who made it", async () => {
    open();
    await screen.findByRole("table", { name: GoalCatalogText.CAPTION });

    expect(cells(rows()[0]!).slice(0, 6)).toEqual(["Reading Fluency", "Indonesian", "Tier 2", "A number: words per minute (higher is better)", "2 criteria", "Active"]);
    expect(cells(rows()[1]!).slice(0, 5)).toEqual(["Self-Regulation", "Indonesian", "2 tiers", "Observation", "Consistent twice in a row"]);
  });

  it("counts the goals at the end of the filters, hides the filter labels, and names the Show filter inside its button", async () => {
    open();
    await screen.findByRole("table", { name: GoalCatalogText.CAPTION });

    expect(screen.getByText("2 goals")).toBeInTheDocument();
    expect(document.getElementById("goal-filter-area-label")).toHaveClass("hidden");
    const show = document.getElementById("goal-filter-show")!;
    expect(show).toHaveTextContent(`${CatalogText.SHOW} ${CatalogText.SHOW_ACTIVE}`);
    expect(within(show).getByText(CatalogText.SHOW)).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByRole("columnheader", { name: GoalCatalogText.COLUMN_ACTIONS }).textContent?.trim()).toBe("");
    expect(within(rows()[0]!).getByText("Reading Fluency")).toHaveAttribute("title", "Reading Fluency");
  });

  it("opens the tiers and the criteria of a goal as a list when there are several", async () => {
    open();
    await screen.findByRole("table", { name: GoalCatalogText.CAPTION });

    await userEvent.click(within(rows()[1]!).getByRole("button", { name: "2 tiers" }));

    expect(await screen.findByText("Tier 1")).toBeInTheDocument();
  });

  it("asks the server for each filter and goes back to the first page", async () => {
    const fetch = open({
      [listPath({ focus_area_id: OTHER_AREA_ID })]: [list([])],
      [listPath({ focus_area_id: OTHER_AREA_ID, tier: "TIER_3" })]: [list([])],
      [listPath({ focus_area_id: OTHER_AREA_ID, tier: "TIER_3", is_active: "all" })]: [list([])],
    });
    await screen.findByRole("table", { name: GoalCatalogText.CAPTION });

    await userEvent.click(screen.getByRole("button", { name: new RegExp(GoalCatalogText.FILTER_AREA) }));
    await userEvent.click(screen.getByRole("option", { name: "Behavior" }));
    expect(await screen.findByText(CatalogText.EMPTY_FILTERED)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: new RegExp(GoalCatalogText.FILTER_TIER) }));
    await userEvent.click(screen.getByRole("option", { name: "Tier 3" }));
    await userEvent.click(screen.getByRole("button", { name: new RegExp(CatalogText.SHOW) }));
    await userEvent.click(screen.getByRole("option", { name: "All" }));

    await vi.waitFor(() => expect(urls(fetch)).toContain(listPath({ focus_area_id: OTHER_AREA_ID, tier: "TIER_3", is_active: "all" })));
  });

  it("says there is no goal when there is none", async () => {
    open({ [listPath()]: [list([])] });

    expect(await screen.findByText(GoalCatalogText.EMPTY_TITLE)).toBeInTheDocument();
  });

  it("offers a retry when the goals cannot be read", async () => {
    open({ [listPath()]: [{ status: 500, body: {} }] });

    expect(await screen.findByText(CatalogText.FAILED_TITLE)).toBeInTheDocument();
  });
});

describe("adding a goal", () => {
  const openForm = async () => {
    await userEvent.click(await screen.findByRole("button", { name: GoalCatalogText.ADD }));
    return dialog();
  };
  const fillNumber = async (form: ReturnType<typeof dialog>) => {
    await userEvent.click(form.getByRole("button", { name: new RegExp(`^${GoalCatalogText.FORM_FOCUS_AREA}`) }));
    await userEvent.click(await screen.findByRole("option", { name: "Indonesian" }));
    await userEvent.click(form.getByRole("checkbox", { name: "Tier 2" }));
    await userEvent.type(form.getByLabelText(/^Goal Title/), "Spelling Accuracy");
    await userEvent.click(form.getByRole("radio", { name: GoalCatalogText.MODE_NUMBER }));
    await userEvent.type(form.getByLabelText(/^Unit/), "errors per page");
    await userEvent.click(form.getByRole("radio", { name: GoalCatalogText.DIRECTION_LOWER }));
    await userEvent.click(form.getByRole("checkbox", { name: "Target reached once" }));
  };

  it("asks a focus area, a tier, a title, how it is measured, and criteria, and keeps Save off until all are there", async () => {
    open();
    const form = await openForm();
    expect(form.getByRole("button", { name: GoalCatalogText.SAVE })).toBeDisabled();
    expect(form.queryByLabelText(/^Unit/)).not.toBeInTheDocument();
    expect(form.queryByRole("group", { name: GoalCatalogText.FORM_CRITERIA })).not.toBeInTheDocument();

    await fillNumber(form);

    expect(form.getByRole("button", { name: GoalCatalogText.SAVE })).toBeEnabled();
  });

  it("sends a number goal with its unit and direction, saves it, and reads the list again", async () => {
    const saved = goal({ id: "b1000000-0000-4000-8000-000000000009", title: "Spelling Accuracy" });
    const fetch = open({ [MTSS_GOAL_TEMPLATES_PATH]: [{ status: 201, body: { data: saved } }], [listPath()]: [list([goal()]), list([goal(), saved])] });
    const form = await openForm();
    await fillNumber(form);

    await userEvent.click(form.getByRole("button", { name: GoalCatalogText.SAVE }));

    await vi.waitFor(() => expect(calls(fetch, "POST")).toHaveLength(1));
    expect(calls(fetch, "POST")[0]!.body).toEqual({ focus_area_id: AREA_ID, tiers: ["TIER_2"], title: "Spelling Accuracy", mode: "QUANTITATIVE", unit: "errors per page", direction: "LOWER_IS_BETTER", criteria: ["TARGET_ONCE"] });
    await vi.waitFor(() => expect(toast.items.map((item) => item.message)).toContain(GoalCatalogText.STORED));
    expect(await screen.findByText("Spelling Accuracy")).toBeInTheDocument();
  });

  it("offers the criteria of the mode, and forgets the unit, the direction and the criteria when the mode changes", async () => {
    open();
    const form = await openForm();
    await userEvent.click(form.getByRole("radio", { name: GoalCatalogText.MODE_NUMBER }));
    expect(form.getAllByRole("checkbox").map((box) => box.closest("label")?.textContent?.trim())).toEqual(["Tier 1", "Tier 2", "Tier 3", "Target reached once", "Target reached twice in a row", "Target reached three times in a row", "Target held for two weeks"]);
    await userEvent.type(form.getByLabelText(/^Unit/), "words");
    await userEvent.click(form.getByRole("checkbox", { name: "Target reached once" }));

    await userEvent.click(form.getByRole("radio", { name: GoalCatalogText.MODE_LEVEL }));

    expect(form.queryByLabelText(/^Unit/)).not.toBeInTheDocument();
    expect(form.getAllByRole("checkbox").map((box) => box.closest("label")?.textContent?.trim()).slice(3)).toEqual(["Consistent twice in a row", "Consistent three times in a row"]);
    expect(form.getByRole("checkbox", { name: "Consistent twice in a row" })).not.toBeChecked();
    await userEvent.click(form.getByRole("radio", { name: GoalCatalogText.MODE_NUMBER }));
    expect(form.getByLabelText(/^Unit/)).toHaveValue("");
  });

  it("shows the reason of the server and keeps the form when the title is taken in that focus area", async () => {
    open({ [MTSS_GOAL_TEMPLATES_PATH]: [{ status: 409, body: { errors: "A goal with this title already exists in this focus area" } }] });
    const form = await openForm();
    await fillNumber(form);

    await userEvent.click(form.getByRole("button", { name: GoalCatalogText.SAVE }));

    expect(await form.findByRole("alert")).toHaveTextContent("A goal with this title already exists in this focus area");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
});

describe("changing, retiring and restoring a goal", () => {
  it("opens a goal as it is, keeps Save off until something differs, and sends the version", async () => {
    const fetch = open({ [mtssGoalTemplatePath(goal().id)]: [ok(goal({ title: "Reading Speed", version: 2 }))] });
    await userEvent.click(await screen.findByRole("button", { name: "Catalog Goal Actions: Reading Fluency" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Edit Goal" }));
    const form = dialog();

    expect(form.getByLabelText(/^Goal Title/)).toHaveValue("Reading Fluency");
    expect(form.getByRole("radio", { name: GoalCatalogText.MODE_NUMBER })).toBeChecked();
    expect(form.getByRole("button", { name: GoalCatalogText.SAVE })).toBeDisabled();
    await userEvent.clear(form.getByLabelText(/^Goal Title/));
    await userEvent.type(form.getByLabelText(/^Goal Title/), "Reading Speed");
    await userEvent.click(form.getByRole("button", { name: GoalCatalogText.SAVE }));

    await vi.waitFor(() => expect(calls(fetch, "PUT")).toHaveLength(1));
    expect(calls(fetch, "PUT")[0]!.body).toMatchObject({ title: "Reading Speed", mode: "QUANTITATIVE", unit: "words per minute", expected_version: 1 });
  });

  it("asks before retiring, and retires with the version when confirmed", async () => {
    const fetch = open({ [mtssGoalTemplateActivePath(goal().id)]: [ok(goal({ is_active: false, version: 2 }))] });
    await userEvent.click(await screen.findByRole("button", { name: "Catalog Goal Actions: Reading Fluency" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Retire" }));
    expect(confirm.request?.title).toBe(GoalCatalogText.RETIRE_TITLE);
    expect(calls(fetch, "PUT")).toHaveLength(0);

    confirm.answer(true);

    await vi.waitFor(() => expect(calls(fetch, "PUT")).toHaveLength(1));
    expect(calls(fetch, "PUT")[0]!.body).toEqual({ is_active: false, expected_version: 1 });
  });

  it("does not retire when the question is declined", async () => {
    const fetch = open();
    await userEvent.click(await screen.findByRole("button", { name: "Catalog Goal Actions: Reading Fluency" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Retire" }));

    confirm.answer(false);

    await vi.waitFor(() => expect(confirm.request).toBeNull());
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(calls(fetch, "PUT")).toHaveLength(0);
  });

  it("restores a retired goal without asking", async () => {
    const fetch = open({ [listPath()]: [list([goal({ is_active: false })])], [mtssGoalTemplateActivePath(goal().id)]: [ok(goal())] });
    await userEvent.click(await screen.findByRole("button", { name: "Catalog Goal Actions: Reading Fluency" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Restore" }));

    await vi.waitFor(() => expect(calls(fetch, "PUT")).toHaveLength(1));
    expect(calls(fetch, "PUT")[0]!.body).toEqual({ is_active: true, expected_version: 1 });
    expect(confirm.request).toBeNull();
  });
});
