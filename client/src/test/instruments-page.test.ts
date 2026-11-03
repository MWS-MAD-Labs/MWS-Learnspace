import { fireEvent, render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiPath, observationPublishPath } from "#lib/constants/api.ts";
import { ButtonLabel, InstrumentText, ObservationText } from "#lib/constants/copy.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";
import { definitionItem, fedcBody } from "./observation-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto: vi.fn() }));

const { default: InstrumentsPage } = await import("../routes/(app)/observations/(overview)/instruments/+page.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");

const LIST = ApiPath.OBSERVATION_DEFINITIONS;
const MANAGER = [Permission.USE, Permission.OBSERVATION_READ, Permission.OBSERVATION_MANAGE];
const draft = definitionItem({ id: "0d3f0000-0000-4000-8000-000000000002", version: 2, published: false, published_at: null });
const published = definitionItem();

const renderAs = (permissions: string[] = MANAGER) => {
  session.user = validMe({ permissions });
  return render(InstrumentsPage);
};
const bodyRows = () => within(screen.getByRole("table")).getAllByRole("row").slice(1);
const cells = (row: HTMLElement) => within(row).getAllByRole("cell").map((cell) => cell.textContent?.trim());
const calls = (fetch: ReturnType<typeof vi.fn>, method: string) => fetch.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === method);
const fill = async (dialog: HTMLElement, key: string, title: string, body: string) => {
  await fireEvent.input(within(dialog).getByLabelText(InstrumentText.KEY_LABEL), { target: { value: key } });
  await fireEvent.input(within(dialog).getByLabelText(InstrumentText.TITLE_LABEL), { target: { value: title } });
  await fireEvent.input(within(dialog).getByLabelText(InstrumentText.BODY_LABEL), { target: { value: body } });
};

describe("/observations/instruments", () => {
  afterEach(() => {
    session.user = null;
    toast.clear();
    confirm.answer(false);
    vi.unstubAllGlobals();
  });

  it("lists every version, newest first, with its question count and status", async () => {
    mockApi({ [LIST]: [ok([published, draft])] });
    renderAs();

    await screen.findByRole("table");
    expect(bodyRows().map((row) => cells(row).slice(0, 5))).toEqual([
      ["FEDC Sample", "fedc-sample", "2", "3", InstrumentText.DRAFT],
      ["FEDC Sample", "fedc-sample", "1", "3", InstrumentText.PUBLISHED],
    ]);
  });

  it("says so when there are none", async () => {
    mockApi({ [LIST]: [ok([])] });
    renderAs();
    expect(await screen.findByText(InstrumentText.EMPTY)).toBeInTheDocument();
  });

  it("keeps the page for managers, without asking the server", () => {
    const fetch = mockApi({});
    renderAs([Permission.USE, Permission.OBSERVATION_READ]);

    expect(screen.getByText(ObservationText.FORBIDDEN_TITLE)).toBeInTheDocument();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("tries again after a failure", async () => {
    mockApi({ [LIST]: [{ status: 500, body: {} }, ok([published])] });
    renderAs();

    await userEvent.click(await screen.findByRole("button", { name: ButtonLabel.TRY_AGAIN }));
    expect(await screen.findByRole("table")).toBeInTheDocument();
  });

  describe("adding one", () => {
    const open = async () => {
      await userEvent.click(await screen.findByRole("button", { name: InstrumentText.NEW }));
      return screen.getByRole("dialog");
    };

    it("sends the key, title and parsed questions, and lists the new version", async () => {
      const fetch = mockApi({ [LIST]: [ok([]), { status: 201, body: { data: draft } }] });
      renderAs();
      const dialog = await open();

      await fill(dialog, " fedc-sample ", " FEDC Sample ", JSON.stringify(fedcBody()));
      await userEvent.click(within(dialog).getByRole("button", { name: InstrumentText.SAVE }));

      await vi.waitFor(() => expect(calls(fetch, "POST")).toHaveLength(1));
      expect(JSON.parse(String((calls(fetch, "POST")[0]![1] as RequestInit).body))).toEqual({ key: "fedc-sample", type: "FEDC", title: "FEDC Sample", body: fedcBody() });
      expect(await screen.findByRole("table")).toBeInTheDocument();
      expect(toast.items.map((item) => item.message)).toContain(InstrumentText.CREATED);
    });

    it("shows where the questions are wrong and does not send", async () => {
      const fetch = mockApi({ [LIST]: [ok([])] });
      renderAs();
      const dialog = await open();

      await fill(dialog, "k", "T", "{nope");
      expect(await within(dialog).findByText(InstrumentText.BODY_INVALID)).toBeInTheDocument();
      expect(within(dialog).getByRole("button", { name: InstrumentText.SAVE })).toBeDisabled();

      await fill(dialog, "k", "T", JSON.stringify({ milestones: [] }));
      expect(within(dialog).queryByText(InstrumentText.BODY_INVALID)).toBeNull();
      expect(within(dialog).getByRole("button", { name: InstrumentText.SAVE })).toBeDisabled();
      expect(calls(fetch, "POST")).toHaveLength(0);
    });

    it("limits and counts the key and the title", async () => {
      mockApi({ [LIST]: [ok([])] });
      renderAs();
      const dialog = await open();

      expect(within(dialog).getByLabelText(InstrumentText.KEY_LABEL)).toHaveAttribute("maxlength", String(LIMITS.OBSERVATION_KEY_MAX));
      expect(within(dialog).getByLabelText(InstrumentText.TITLE_LABEL)).toHaveAttribute("maxlength", String(LIMITS.OBSERVATION_TITLE_MAX));
      expect(within(dialog).getByText(`0/${LIMITS.OBSERVATION_KEY_MAX}`)).toBeInTheDocument();
    });

    it("shows what the server refused and keeps the dialog", async () => {
      mockApi({ [LIST]: [ok([]), { status: 409, body: { errors: "The key belongs to another type of instrument" } }] });
      renderAs();
      const dialog = await open();

      await fill(dialog, "k", "T", JSON.stringify(fedcBody()));
      await userEvent.click(within(dialog).getByRole("button", { name: InstrumentText.SAVE }));

      expect(await within(dialog).findByText("The key belongs to another type of instrument")).toBeInTheDocument();
    });
  });

  describe("publishing", () => {
    it("offers publish on a draft only, and asks first", async () => {
      const fetch = mockApi({ [LIST]: [ok([published, draft])], [observationPublishPath(draft.id)]: [ok({ ...draft, published: true, published_at: "2026-11-03T01:00:00Z" })] });
      renderAs();
      await screen.findByRole("table");
      expect(screen.getAllByRole("button", { name: new RegExp(InstrumentText.ROW_ACTIONS) })).toHaveLength(1);

      await userEvent.click(screen.getByRole("button", { name: `${InstrumentText.ROW_ACTIONS}: FEDC Sample v2` }));
      await userEvent.click(screen.getByRole("menuitem", { name: InstrumentText.PUBLISH }));
      await vi.waitFor(() => expect(confirm.request).not.toBeNull());
      expect(calls(fetch, "POST")).toHaveLength(0);
      confirm.answer(true);

      await vi.waitFor(() => expect(calls(fetch, "POST")).toHaveLength(1));
      await vi.waitFor(() => expect(toast.items.map((item) => item.message)).toContain(InstrumentText.PUBLISHED_TOAST));
      expect(screen.queryAllByRole("button", { name: new RegExp(InstrumentText.ROW_ACTIONS) })).toHaveLength(0);
    });

    it("sends nothing when the manager says no", async () => {
      const fetch = mockApi({ [LIST]: [ok([draft])] });
      renderAs();
      await screen.findByRole("table");

      await userEvent.click(screen.getByRole("button", { name: `${InstrumentText.ROW_ACTIONS}: FEDC Sample v2` }));
      await userEvent.click(screen.getByRole("menuitem", { name: InstrumentText.PUBLISH }));
      await vi.waitFor(() => expect(confirm.request).not.toBeNull());
      confirm.answer(false);

      await vi.waitFor(() => expect(confirm.request).toBeNull());
      expect(calls(fetch, "POST")).toHaveLength(0);
    });

    it("reloads when someone else published it first", async () => {
      mockApi({ [LIST]: [ok([draft]), ok([{ ...draft, published: true }])], [observationPublishPath(draft.id)]: [{ status: 409, body: { errors: "Published" } }] });
      renderAs();
      await screen.findByRole("table");

      await userEvent.click(screen.getByRole("button", { name: `${InstrumentText.ROW_ACTIONS}: FEDC Sample v2` }));
      await userEvent.click(screen.getByRole("menuitem", { name: InstrumentText.PUBLISH }));
      await vi.waitFor(() => expect(confirm.request).not.toBeNull());
      confirm.answer(true);

      await vi.waitFor(() => expect(screen.queryAllByRole("button", { name: new RegExp(InstrumentText.ROW_ACTIONS) })).toHaveLength(0));
    });
  });
});
