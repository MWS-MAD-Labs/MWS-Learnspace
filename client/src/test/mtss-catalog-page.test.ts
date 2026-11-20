import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MTSS_FOCUS_AREAS_PATH, MTSS_FOCUS_AREA_OPTIONS_PATH, mtssFocusAreaActivePath, mtssFocusAreaPath, mtssFocusAreasCatalogPath } from "#lib/constants/api.ts";
import { CatalogText, FocusAreaText } from "#lib/constants/copy.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";
import { AREA_ID, catalogArea } from "./intervention-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));

const { default: CatalogPage } = await import("../routes/(app)/mtss-catalog/+page.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");

const MANAGER = [Permission.USE, Permission.MTSS_READ, Permission.MTSS_WRITE, Permission.MTSS_MANAGE];
const options = { subjects: [{ key: "bahasa indonesia", name: "Bahasa Indonesia" }, { key: "mathematics", name: "Mathematics" }], job_positions: ["Teacher", "Coordinator"], roles: ["HOMEROOM", "SUPPORTING_HOMEROOM", "SUBJECT_TEACHER"] };
const listPath = (show = "true") => mtssFocusAreasCatalogPath({ is_active: show });
const calls = (fetch: ReturnType<typeof vi.fn>, method: string) => (fetch.mock.calls as unknown as [unknown, RequestInit | undefined][]).filter(([, init]) => init?.method === method).map(([url, init]) => ({ url: String(url), body: JSON.parse(String(init!.body)) }));
const urls = (fetch: ReturnType<typeof vi.fn>) => (fetch.mock.calls as unknown as [unknown][]).map(([url]) => String(url));
const rows = () => within(screen.getByRole("table", { name: FocusAreaText.CAPTION })).getAllByRole("row").slice(1);
const cells = (row: HTMLElement) => within(row).getAllByRole("cell").map((cell) => cell.textContent?.trim().replace(/\s+/g, " "));

const open = (routes: Parameters<typeof mockApi>[0] = {}, permissions = MANAGER) => {
  const fetch = mockApi({
    [listPath()]: [ok([catalogArea(), catalogArea({ id: "a2000000-0000-4000-8000-000000000002", name: "Behavior", is_universal: true, rules: [], created_by: null })])],
    [MTSS_FOCUS_AREA_OPTIONS_PATH]: [ok(options)],
    ...routes,
  });
  session.user = validMe({ permissions });
  render(CatalogPage);
  return fetch;
};
const dialog = () => within(screen.getByRole("dialog"));

afterEach(() => {
  session.user = null;
  toast.clear();
  confirm.request?.resolve(false);
  vi.unstubAllGlobals();
});

describe("the focus areas of the catalog", () => {
  it("lists each with whether it is universal, who may use it, its status and who made it", async () => {
    open();
    await screen.findByRole("table", { name: FocusAreaText.CAPTION });

    expect(cells(rows()[0]!).slice(0, 5)).toEqual(["Indonesian", "No", "Subject Bahasa Indonesia", "Active", "Manager One"]);
    expect(cells(rows()[1]!).slice(0, 5)).toEqual(["Behavior", "Yes", "-", "Active", "System"]);
  });

  it("shows several rules as a count that opens a list", async () => {
    open({ [listPath()]: [ok([catalogArea({ rules: [{ subject: null, job_position: null, role: "HOMEROOM" as never }, { subject: { key: "math", name: "Mathematics" }, job_position: "Teacher", role: null }] })])] });
    await screen.findByRole("table", { name: FocusAreaText.CAPTION });

    await userEvent.click(within(rows()[0]!).getByRole("button", { name: "2 rules" }));

    expect(await screen.findByText("Role Homeroom")).toBeInTheDocument();
    expect(screen.getByText("Subject Mathematics and Job Position Teacher")).toBeInTheDocument();
  });

  it("asks the server for the retired ones or for all when the filter changes", async () => {
    const fetch = open({ [listPath("false")]: [ok([catalogArea({ is_active: false })])], [listPath("all")]: [ok([])] });
    await screen.findByRole("table", { name: FocusAreaText.CAPTION });

    await userEvent.click(screen.getByRole("button", { name: new RegExp(CatalogText.SHOW) }));
    await userEvent.click(screen.getByRole("option", { name: "Retired" }));

    await vi.waitFor(() => expect(cells(rows()[0]!)[3]).toBe("Retired"));
    expect(urls(fetch)).toContain(listPath("false"));
  });

  it("says there is none, and that nothing matches a filter", async () => {
    open({ [listPath()]: [ok([])] });

    expect(await screen.findByText(CatalogText.EMPTY_TITLE)).toBeInTheDocument();
  });

  it("offers a retry when the catalog cannot be read", async () => {
    open({ [listPath()]: [{ status: 500, body: {} }] });

    expect(await screen.findByText(CatalogText.FAILED_TITLE)).toBeInTheDocument();
  });
});

describe("adding a focus area", () => {
  const openForm = async () => {
    await userEvent.click(await screen.findByRole("button", { name: FocusAreaText.ADD }));
    return dialog();
  };

  it("asks a name and, for each rule, something to look at, and keeps Save off until both are there", async () => {
    open();
    const form = await openForm();
    expect(form.getByRole("button", { name: FocusAreaText.SAVE })).toBeDisabled();

    await userEvent.type(form.getByLabelText(/^Name/), "Science");
    expect(form.getByRole("button", { name: FocusAreaText.SAVE })).toBeEnabled();
    await userEvent.click(form.getByRole("button", { name: FocusAreaText.ADD_RULE }));
    expect(form.getByText(FocusAreaText.RULE_EMPTY)).toBeInTheDocument();
    expect(form.getByRole("button", { name: FocusAreaText.SAVE })).toBeDisabled();
  });

  it("sends the name, whether it is universal and each rule, and reads the list again", async () => {
    const fetch = open({ [MTSS_FOCUS_AREAS_PATH]: [{ status: 201, body: { data: catalogArea({ name: "Science" }) } }], [listPath()]: [ok([catalogArea()]), ok([catalogArea(), catalogArea({ name: "Science", id: "a2000000-0000-4000-8000-000000000003" })])] });
    const form = await openForm();
    await userEvent.type(form.getByLabelText(/^Name/), "Science");
    await userEvent.click(form.getByRole("button", { name: FocusAreaText.ADD_RULE }));
    await userEvent.click(form.getByRole("button", { name: new RegExp(`^${FocusAreaText.SUBJECT}`) }));
    await userEvent.click(await screen.findByRole("option", { name: "Mathematics" }));
    await userEvent.click(form.getByRole("button", { name: new RegExp(`^${FocusAreaText.ROLE}`) }));
    await userEvent.click(await screen.findByRole("option", { name: "Subject Teacher" }));

    await userEvent.click(form.getByRole("button", { name: FocusAreaText.SAVE }));

    await vi.waitFor(() => expect(calls(fetch, "POST")).toHaveLength(1));
    expect(calls(fetch, "POST")[0]!.body).toEqual({ name: "Science", is_universal: false, rules: [{ subject_key: "mathematics", role: "SUBJECT_TEACHER" }] });
    await vi.waitFor(() => expect(toast.items.map((item) => item.message)).toContain(FocusAreaText.STORED));
    expect(await screen.findByText("Science")).toBeInTheDocument();
  });

  it("refuses the same rule twice, and removes a rule", async () => {
    open();
    const form = await openForm();
    await userEvent.type(form.getByLabelText(/^Name/), "Science");
    for (let n = 0; n < 2; n += 1) {
      await userEvent.click(form.getByRole("button", { name: FocusAreaText.ADD_RULE }));
    }
    const roles = form.getAllByRole("button", { name: new RegExp(`^${FocusAreaText.ROLE}`) });
    for (const trigger of roles) {
      await userEvent.click(trigger);
      await userEvent.click(await screen.findByRole("option", { name: "Homeroom" }));
    }

    expect(form.getByText(FocusAreaText.RULE_TWICE)).toBeInTheDocument();
    expect(form.getByRole("button", { name: FocusAreaText.SAVE })).toBeDisabled();
    await userEvent.click(form.getByRole("button", { name: `${FocusAreaText.REMOVE_RULE} 2` }));
    expect(form.getByRole("button", { name: FocusAreaText.SAVE })).toBeEnabled();
  });

  it("shows the reason of the server and keeps the form when the name is taken", async () => {
    open({ [MTSS_FOCUS_AREAS_PATH]: [{ status: 409, body: { errors: "A focus area with this name already exists" } }] });
    const form = await openForm();
    await userEvent.type(form.getByLabelText(/^Name/), "Indonesian");

    await userEvent.click(form.getByRole("button", { name: FocusAreaText.SAVE }));

    expect(await form.findByRole("alert")).toHaveTextContent("A focus area with this name already exists");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
});

describe("changing, retiring and restoring", () => {
  it("opens a focus area as it is, keeps Save off until something differs, and sends the version", async () => {
    const fetch = open({ [mtssFocusAreaPath(AREA_ID)]: [ok(catalogArea({ name: "Bahasa", version: 2 }))] });
    await userEvent.click(await screen.findByRole("button", { name: "Focus Area Actions: Indonesian" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Edit Focus Area" }));
    const form = dialog();

    expect(form.getByLabelText(/^Name/)).toHaveValue("Indonesian");
    expect(form.getByRole("button", { name: FocusAreaText.SAVE })).toBeDisabled();
    await userEvent.clear(form.getByLabelText(/^Name/));
    await userEvent.type(form.getByLabelText(/^Name/), "Bahasa");
    await userEvent.click(form.getByRole("button", { name: FocusAreaText.SAVE }));

    await vi.waitFor(() => expect(calls(fetch, "PUT")).toHaveLength(1));
    expect(calls(fetch, "PUT")[0]!.body).toEqual({ name: "Bahasa", is_universal: false, rules: [{ subject_key: "bahasa indonesia" }], expected_version: 1 });
  });

  it("asks before retiring, and retires with the version when confirmed", async () => {
    const fetch = open({ [mtssFocusAreaActivePath(AREA_ID)]: [ok(catalogArea({ is_active: false, version: 2 }))] });
    await userEvent.click(await screen.findByRole("button", { name: "Focus Area Actions: Indonesian" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Retire" }));
    expect(confirm.request?.title).toBe(FocusAreaText.RETIRE_TITLE);
    expect(calls(fetch, "PUT")).toHaveLength(0);

    confirm.answer(true);

    await vi.waitFor(() => expect(calls(fetch, "PUT")).toHaveLength(1));
    expect(calls(fetch, "PUT")[0]).toEqual({ url: expect.stringContaining("/active"), body: { is_active: false, expected_version: 1 } });
    await vi.waitFor(() => expect(toast.items.map((item) => item.message)).toContain(FocusAreaText.RETIRED_DONE));
  });

  it("does not retire when the question is declined", async () => {
    const fetch = open();
    await userEvent.click(await screen.findByRole("button", { name: "Focus Area Actions: Indonesian" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Retire" }));

    confirm.answer(false);

    await vi.waitFor(() => expect(confirm.request).toBeNull());
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(calls(fetch, "PUT")).toHaveLength(0);
  });

  it("restores a retired focus area without asking", async () => {
    const fetch = open({ [listPath()]: [ok([catalogArea({ is_active: false })])], [mtssFocusAreaActivePath(AREA_ID)]: [ok(catalogArea())] });
    await userEvent.click(await screen.findByRole("button", { name: "Focus Area Actions: Indonesian" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Restore" }));

    await vi.waitFor(() => expect(calls(fetch, "PUT")).toHaveLength(1));
    expect(calls(fetch, "PUT")[0]!.body).toEqual({ is_active: true, expected_version: 1 });
    expect(confirm.request).toBeNull();
  });
});
