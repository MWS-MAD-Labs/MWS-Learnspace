import { cleanup, render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { iepCatalogActivePath, iepCatalogPath } from "#lib/constants/api.ts";
import { IepCatalogKindLabel, IepCatalogText } from "#lib/constants/copy.ts";
import { IepCatalogKind } from "#lib/constants/iep-program.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { Route } from "#lib/constants/routes.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";
import { CATALOG, catalogItem } from "./iep-program-fixtures.ts";

const { goto } = vi.hoisted(() => ({ goto: vi.fn() }));
vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto, afterNavigate: () => undefined }));
vi.mock("$app/state", () => ({ page: { params: {}, url: new URL("http://app.test/iep/catalog") } }));

const { default: CatalogPage } = await import("../routes/(app)/iep/catalog/+page.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");

const LIST = iepCatalogPath({ includeInactive: true });
const MANAGER = [Permission.USE, Permission.IEP_READ, Permission.IEP_MANAGE];
const calls = (fetch: ReturnType<typeof vi.fn>, method: string) => fetch.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === method);
const sent = (fetch: ReturnType<typeof vi.fn>, method: string) => JSON.parse(String((calls(fetch, method)[0]![1] as RequestInit).body));
const list = (kind: IepCatalogKind) => screen.getByRole("region", { name: IepCatalogKindLabel[kind] });

afterEach(() => {
  session.user = null;
  toast.clear();
  goto.mockClear();
  cleanup();
  vi.unstubAllGlobals();
});

describe("/iep/catalog", () => {
  it("shows every list the IEP chooses from, with what is turned off marked", async () => {
    session.user = validMe({ permissions: MANAGER });
    mockApi({ [LIST]: [ok({ items: [...CATALOG, catalogItem(IepCatalogKind.EVALUATION_METHOD, "Informal", { is_active: false })] })] });
    render(CatalogPage);

    await screen.findByRole("region", { name: IepCatalogKindLabel[IepCatalogKind.PLACEMENT] });
    // The subjects are Central's and are not listed here.
    expect(Object.values(IepCatalogKind).filter((kind) => kind !== IepCatalogKind.SUBJECT).every((kind) => screen.queryByRole("region", { name: IepCatalogKindLabel[kind] }) !== null)).toBe(true);
    expect(screen.queryByRole("region", { name: IepCatalogKindLabel[IepCatalogKind.SUBJECT] })).toBeNull();
    expect(within(list(IepCatalogKind.EVALUATION_METHOD)).getByText("Portofolio")).toBeInTheDocument();
    expect(within(list(IepCatalogKind.EVALUATION_METHOD)).getByText(IepCatalogText.OFF)).toBeInTheDocument();
  });

  it("adds an item with Add off until something is typed", async () => {
    session.user = validMe({ permissions: MANAGER });
    const created = catalogItem(IepCatalogKind.PERFORMANCE_AREA, "Seni");
    const fetch = mockApi({ [LIST]: [ok({ items: CATALOG }), ok({ items: [...CATALOG, created] })] });
    fetch.mockImplementation(((original) => (input: RequestInfo | URL, init?: RequestInit) => (init?.method === "POST" ? Promise.resolve(new Response(JSON.stringify({ data: created }), { status: 201 })) : original(input)))(fetch.getMockImplementation()!));
    render(CatalogPage);
    await screen.findByRole("region", { name: IepCatalogKindLabel[IepCatalogKind.PLACEMENT] });

    await userEvent.click(within(list(IepCatalogKind.PERFORMANCE_AREA)).getByRole("button", { name: IepCatalogText.ADD }));
    const add = within(list(IepCatalogKind.PERFORMANCE_AREA)).getAllByRole("button", { name: IepCatalogText.ADD }).at(-1)!;
    expect(add).toBeDisabled();
    await userEvent.type(within(list(IepCatalogKind.PERFORMANCE_AREA)).getByLabelText(IepCatalogText.NEW_LABEL), "Seni");
    await userEvent.click(add);

    await vi.waitFor(() => expect(calls(fetch, "POST")).toHaveLength(1));
    expect(sent(fetch, "POST")).toEqual({ kind: IepCatalogKind.PERFORMANCE_AREA, label: "Seni" });
    expect(await within(list(IepCatalogKind.PERFORMANCE_AREA)).findByText("Seni")).toBeInTheDocument();
  });

  it("keeps a list Central holds read only: no Add, Rename or Turn Off", async () => {
    session.user = validMe({ permissions: MANAGER });
    mockApi({ [LIST]: [ok({ items: [...CATALOG, catalogItem(IepCatalogKind.PARENT_COMMUNICATION, "Email", { from_central: true })] })] });
    render(CatalogPage);
    await screen.findByRole("region", { name: IepCatalogKindLabel[IepCatalogKind.PLACEMENT] });

    const held = within(list(IepCatalogKind.PARENT_COMMUNICATION));
    expect(held.getByText("Email")).toBeInTheDocument();
    expect(held.getByText(IepCatalogText.IN_CENTRAL)).toBeInTheDocument();
    expect(held.queryByRole("button")).toBeNull();
    // A list Central does not hold stays editable.
    expect(within(list(IepCatalogKind.EVALUATION_METHOD)).getByRole("button", { name: IepCatalogText.ADD })).toBeInTheDocument();
  });

  it("turns an item off with the version it was read at", async () => {
    session.user = validMe({ permissions: MANAGER });
    const item = CATALOG.find((entry) => entry.label === "Portofolio")!;
    const fetch = mockApi({ [LIST]: [ok({ items: CATALOG })], [iepCatalogActivePath(item.id)]: [ok({ ...item, is_active: false, version: 2 })] });
    render(CatalogPage);
    await screen.findByRole("region", { name: IepCatalogKindLabel[IepCatalogKind.PLACEMENT] });

    await userEvent.click(within(list(IepCatalogKind.EVALUATION_METHOD)).getByRole("button", { name: IepCatalogText.TURN_OFF }));

    await vi.waitFor(() => expect(calls(fetch, "PUT")).toHaveLength(1));
    expect(sent(fetch, "PUT")).toEqual({ is_active: false, expected_version: 1 });
  });

  it("is for the coordinator: anyone else goes home", async () => {
    session.user = validMe({ permissions: [Permission.USE, Permission.IEP_READ, Permission.IEP_WRITE] });
    mockApi({ [LIST]: [ok({ items: [] })] });
    render(CatalogPage);

    await vi.waitFor(() => expect(goto).toHaveBeenCalledWith(Route.HOME, { replaceState: true }));
    expect(screen.queryByRole("heading", { name: IepCatalogText.TITLE })).toBeNull();
  });
});
