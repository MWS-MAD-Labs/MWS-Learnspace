import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mtssCasesPath, mtssStrategiesPath, mtssStrategyActivePath, mtssStrategyPath, MTSS_STRATEGIES_PATH } from "#lib/constants/api.ts";
import { MtssText } from "#lib/constants/copy.ts";
import { MtssArea, MtssCaseStatus, MtssTier } from "#lib/constants/mtss.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { Route } from "#lib/constants/routes.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";
import { mtssCase, paging, strategy } from "./mtss-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
const goto = vi.fn();
vi.mock("$app/navigation", () => ({ goto: (...args: unknown[]) => goto(...args) }));

const { default: MtssPage } = await import("../routes/(app)/mtss/+page.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");

const READER = [Permission.USE, Permission.MTSS_READ];
const WRITER = [...READER, Permission.MTSS_WRITE];
const MANAGER = [...READER, Permission.MTSS_MANAGE];

const casesPath = mtssCasesPath({ page: "1", size: "10" });
const strategiesPath = mtssStrategiesPath({ is_active: "true", page: "1", size: "10" });
const list = <T>(items: T[]) => ok({ items, paging: paging(items.length) });

const open = (permissions: string[], routes: Parameters<typeof mockApi>[0] = {}) => {
  const fetch = mockApi({ [casesPath]: [list([mtssCase()])], [strategiesPath]: [list([strategy()])], ...routes });
  session.user = validMe({ permissions });
  render(MtssPage);
  return fetch;
};
const calls = (fetch: ReturnType<typeof vi.fn>, method: string) => (fetch.mock.calls as unknown as [unknown, RequestInit | undefined][]).filter(([, init]) => init?.method === method);
const rows = (name: string) => within(screen.getByRole("table", { name })).getAllByRole("row").slice(1);

afterEach(() => {
  session.user = null;
  toast.clear();
  goto.mockReset();
  vi.unstubAllGlobals();
});

describe("/mtss for someone who may only read", () => {
  it("lists the cases with their student, areas, status, tier and lead, and no way to open one", async () => {
    open(READER);

    await screen.findByRole("table", { name: MtssText.CASES_CAPTION });
    const cells = within(rows(MtssText.CASES_CAPTION)[0]!).getAllByRole("cell").map((cell) => cell.textContent?.trim());
    expect(cells.slice(0, 6)).toEqual(["Ana Putri", "MTSS-2026-0001", "Literacy", "Intake", "Not Decided", "Lead Teacher"]);
    expect(screen.getByRole("link", { name: "Ana Putri" })).toHaveAttribute("href", expect.stringContaining("/mtss/cases/"));
    expect(screen.queryByRole("button", { name: MtssText.OPEN_CASE })).not.toBeInTheDocument();
  });

  it("shows several areas as a count that opens a list", async () => {
    open(READER, { [casesPath]: [list([mtssCase({ areas: [MtssArea.LITERACY, MtssArea.SEL] })])] });

    await screen.findByRole("table", { name: MtssText.CASES_CAPTION });

    expect(within(rows(MtssText.CASES_CAPTION)[0]!).getByRole("button", { name: `2 ${MtssText.AREAS_MANY}` })).toBeInTheDocument();
  });

  it("reads the cases again with the status that is chosen", async () => {
    const fetch = open(READER, { [mtssCasesPath({ status: MtssCaseStatus.ACTIVE, page: "1", size: "10" })]: [list([])] });
    await screen.findByRole("table", { name: MtssText.CASES_CAPTION });

    await userEvent.click(screen.getByRole("button", { name: new RegExp(MtssText.STATUS_FILTER) }));
    await userEvent.click(screen.getByRole("option", { name: "Active" }));

    expect(await screen.findByText(MtssText.EMPTY_CASES_FILTERED)).toBeInTheDocument();
    expect((fetch.mock.calls as unknown as [unknown][]).some(([url]) => String(url).includes("status=ACTIVE"))).toBe(true);
  });

  it("reads the library on the second view, without Add Strategy or actions", async () => {
    const fetch = open(READER);
    await screen.findByRole("table", { name: MtssText.CASES_CAPTION });
    expect((fetch.mock.calls as unknown as [unknown][]).some(([url]) => String(url).includes("/api/mtss/strategies"))).toBe(false);

    await userEvent.click(screen.getByRole("tab", { name: MtssText.TAB_STRATEGIES }));

    await screen.findByRole("table", { name: MtssText.STRATEGIES_CAPTION });
    const cells = within(rows(MtssText.STRATEGIES_CAPTION)[0]!).getAllByRole("cell").map((cell) => cell.textContent?.trim());
    expect(cells.slice(0, 5)).toEqual(["Check In Check Out", "Tier 2", "2 areas", "10 min", "One To One"]);
    expect(screen.queryByRole("button", { name: MtssText.ADD_STRATEGY })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: new RegExp(`^${MtssText.EDIT_STRATEGY}`) })).not.toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: MtssText.COLUMN_ACTIVE })).not.toBeInTheDocument();
  });

  it("opens a strategy to read how it works", async () => {
    open(READER);
    await userEvent.click(screen.getByRole("tab", { name: MtssText.TAB_STRATEGIES }));
    await screen.findByRole("table", { name: MtssText.STRATEGIES_CAPTION });

    await userEvent.click(screen.getByRole("button", { name: "Check In Check Out" }));

    const dialog = await screen.findByRole("dialog", { name: "Check In Check Out" });
    expect(within(dialog).getByText("The student meets the mentor before and after school.")).toBeInTheDocument();
    expect(within(dialog).getByText("Greet")).toBeInTheDocument();
  });
});

describe("/mtss for those who write and those who manage", () => {
  it("gives a teacher who writes the Open Case button, which goes to the form", async () => {
    open(WRITER);
    await screen.findByRole("table", { name: MtssText.CASES_CAPTION });

    await userEvent.click(screen.getByRole("button", { name: MtssText.OPEN_CASE }));

    expect(goto).toHaveBeenCalledWith(Route.MTSS_NEW_CASE);
  });

  it("gives a manager Add Strategy on the library, sending the form as the server wants it", async () => {
    const added = strategy({ id: "5a000000-0000-4000-8000-000000000002", name: "Peer Tutoring" });
    const fetch = open(MANAGER, { [MTSS_STRATEGIES_PATH]: [{ status: 201, body: { data: added } }] });
    await userEvent.click(screen.getByRole("tab", { name: MtssText.TAB_STRATEGIES }));
    await screen.findByRole("table", { name: MtssText.STRATEGIES_CAPTION });

    await userEvent.click(screen.getByRole("button", { name: MtssText.ADD_STRATEGY }));
    const dialog = await screen.findByRole("dialog", { name: MtssText.ADD_STRATEGY_TITLE });
    const save = within(dialog).getByRole("button", { name: MtssText.ADD_STRATEGY });
    expect(save).toBeDisabled();

    await userEvent.type(within(dialog).getByLabelText(MtssText.NAME_LABEL), "Peer Tutoring");
    await userEvent.type(within(dialog).getByLabelText(MtssText.OVERVIEW_LABEL), "Older students help.");
    await userEvent.type(within(dialog).getByLabelText(MtssText.HOW_LABEL), "Pairs of students work.");
    await userEvent.click(within(dialog).getByRole("button", { name: new RegExp(MtssText.TIERS_LABEL) }));
    await userEvent.click(screen.getByRole("option", { name: "Tier 1" }));
    await userEvent.click(within(dialog).getByRole("button", { name: new RegExp(MtssText.STRATEGY_AREAS_LABEL) }));
    await userEvent.click(screen.getByRole("option", { name: "Literacy" }));
    await userEvent.type(within(dialog).getByLabelText(new RegExp(MtssText.STEPS_LABEL)), "Pair up{enter}Practice");
    expect(save).toBeEnabled();
    await userEvent.click(save);

    await vi.waitFor(() => expect(calls(fetch, "POST")).toHaveLength(1));
    expect(JSON.parse(String(calls(fetch, "POST")[0]![1]!.body))).toMatchObject({ name: "Peer Tutoring", tiers: [MtssTier.TIER_1], areas: [MtssArea.LITERACY], steps: ["Pair up", "Practice"], best_for: [], duration_minutes: null, group_friendly: false, tags: [] });
    expect(toast.items.map((item) => item.message)).toContain(MtssText.STRATEGY_ADDED);
  });

  it("changes a strategy with the version it was read at, and keeps Save off until something changes", async () => {
    const fetch = open(MANAGER, { [strategiesPath]: [list([strategy({ version: 3 })])], [mtssStrategyPath(strategy().id)]: [ok(strategy({ name: "Check In Daily", version: 4 }))] });
    await userEvent.click(screen.getByRole("tab", { name: MtssText.TAB_STRATEGIES }));
    await screen.findByRole("table", { name: MtssText.STRATEGIES_CAPTION });

    await userEvent.click(screen.getByRole("button", { name: `${MtssText.EDIT_STRATEGY}: Check In Check Out` }));
    const dialog = await screen.findByRole("dialog", { name: MtssText.EDIT_STRATEGY });
    const save = within(dialog).getByRole("button", { name: MtssText.EDIT_STRATEGY });
    expect(save).toBeDisabled();
    await userEvent.clear(within(dialog).getByLabelText(MtssText.NAME_LABEL));
    await userEvent.type(within(dialog).getByLabelText(MtssText.NAME_LABEL), "Check In Daily");
    expect(save).toBeEnabled();
    await userEvent.click(save);

    await vi.waitFor(() => expect(calls(fetch, "PUT")).toHaveLength(1));
    expect(JSON.parse(String(calls(fetch, "PUT")[0]![1]!.body))).toMatchObject({ name: "Check In Daily", expected_version: 3 });
  });

  it("shows the reason of the server when it refuses a name that is taken, and keeps the form open", async () => {
    open(MANAGER, { [MTSS_STRATEGIES_PATH]: [{ status: 409, body: { errors: "A strategy with this name already exists" } }] });
    await userEvent.click(screen.getByRole("tab", { name: MtssText.TAB_STRATEGIES }));
    await screen.findByRole("table", { name: MtssText.STRATEGIES_CAPTION });
    await userEvent.click(screen.getByRole("button", { name: MtssText.ADD_STRATEGY }));
    const dialog = await screen.findByRole("dialog", { name: MtssText.ADD_STRATEGY_TITLE });
    await userEvent.type(within(dialog).getByLabelText(MtssText.NAME_LABEL), "Check In Check Out");
    await userEvent.type(within(dialog).getByLabelText(MtssText.OVERVIEW_LABEL), "o");
    await userEvent.type(within(dialog).getByLabelText(MtssText.HOW_LABEL), "h");
    await userEvent.click(within(dialog).getByRole("button", { name: new RegExp(MtssText.TIERS_LABEL) }));
    await userEvent.click(screen.getByRole("option", { name: "Tier 2" }));
    await userEvent.click(within(dialog).getByRole("button", { name: new RegExp(MtssText.STRATEGY_AREAS_LABEL) }));
    await userEvent.click(screen.getByRole("option", { name: "Behavior" }));
    await userEvent.click(within(dialog).getByRole("button", { name: MtssText.ADD_STRATEGY }));

    expect(await within(dialog).findByRole("alert")).toHaveTextContent("A strategy with this name already exists");
  });

  it("retires a strategy after asking, with its version", async () => {
    const fetch = open(MANAGER, { [strategiesPath]: [list([strategy({ version: 5 })])], [mtssStrategyActivePath(strategy().id)]: [ok(strategy({ is_active: false, version: 6 }))] });
    await userEvent.click(screen.getByRole("tab", { name: MtssText.TAB_STRATEGIES }));
    await screen.findByRole("table", { name: MtssText.STRATEGIES_CAPTION });
    expect(within(rows(MtssText.STRATEGIES_CAPTION)[0]!).getByText(MtssText.ACTIVE)).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: `${MtssText.RETIRE}: Check In Check Out` }));
    await vi.waitFor(() => expect(confirm.request).not.toBeNull());
    expect(confirm.request?.title).toBe(MtssText.RETIRE_TITLE);
    confirm.answer(true);

    await vi.waitFor(() => expect(calls(fetch, "PUT")).toHaveLength(1));
    expect(JSON.parse(String(calls(fetch, "PUT")[0]![1]!.body))).toEqual({ is_active: false, expected_version: 5 });
  });
});

describe("/mtss without the permission", () => {
  it("goes home and asks for nothing", () => {
    const fetch = open([Permission.USE]);

    expect(goto).toHaveBeenCalledWith(Route.HOME, { replaceState: true });
    expect(fetch).not.toHaveBeenCalled();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });
});
