import { fireEvent, render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiPath, observationDefinitionPath, observationPublishPath } from "#lib/constants/api.ts";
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
const type = (dialog: HTMLElement, label: string, value: string) => fireEvent.input(within(dialog).getByLabelText(label), { target: { value } });
const fill = async (dialog: HTMLElement, key: string, title: string) => {
  await type(dialog, InstrumentText.KEY_LABEL, key);
  await type(dialog, InstrumentText.TITLE_LABEL, title);
  await type(dialog, `${InstrumentText.MILESTONE_TITLE_LABEL} 1`, "Regulation");
  await type(dialog, `${InstrumentText.QUESTION_LABEL} 1.1`, "Looks at the speaker");
};
const act = (dialog: HTMLElement, label: string, target: string) => userEvent.click(within(dialog).getByRole("button", { name: `${label}: ${target}` }));
const sentBody = (fetch: ReturnType<typeof vi.fn>, method: string) => JSON.parse(String((calls(fetch, method)[0]![1] as RequestInit).body));
const openMenu = async (item: typeof draft, name: string) => {
  await userEvent.click(await screen.findByRole("button", { name: `${InstrumentText.ROW_ACTIONS}: ${item.title} v${item.version}` }));
  await userEvent.click(screen.getByRole("menuitem", { name }));
  return screen.getByRole("dialog");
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

    it("starts with one milestone and one question, and the four answer choices with their points", async () => {
      mockApi({ [LIST]: [ok([])] });
      renderAs();
      const dialog = await open();

      expect(within(dialog).getByLabelText(`${InstrumentText.MILESTONE_TITLE_LABEL} 1`)).toBeInTheDocument();
      expect(within(dialog).getByLabelText(`${InstrumentText.QUESTION_LABEL} 1.1`)).toBeInTheDocument();
      const choices = within(within(dialog).getByRole("region", { name: InstrumentText.ANSWERS_TITLE })).getAllByRole("listitem").map((item) => item.textContent?.replace(/\s+/g, " ").trim());
      expect(choices).toEqual(["Always (3)", "Sometimes (2)", "Never (1)", "With Assistance (0)"]);
      expect(within(dialog).queryByRole("textbox", { name: /JSON/i })).toBeNull();
    });

    it("sends the key, title and the questions as typed, with ids and numbers made from the order", async () => {
      const fetch = mockApi({ [LIST]: [ok([]), { status: 201, body: { data: draft } }] });
      renderAs();
      const dialog = await open();

      await fill(dialog, " fedc-sample ", " FEDC Sample ");
      await userEvent.click(within(dialog).getByRole("button", { name: `${InstrumentText.ADD_QUESTION}: ${InstrumentText.MILESTONE_LABEL} 1` }));
      await type(dialog, `${InstrumentText.QUESTION_LABEL} 1.2`, "Stays calm");
      await userEvent.click(within(dialog).getByRole("button", { name: InstrumentText.ADD_MILESTONE }));
      await type(dialog, `${InstrumentText.MILESTONE_TITLE_LABEL} 2`, "Engaging");
      await type(dialog, `${InstrumentText.QUESTION_LABEL} 2.1`, "Smiles back");
      await userEvent.click(within(dialog).getByRole("button", { name: InstrumentText.SAVE }));

      await vi.waitFor(() => expect(calls(fetch, "POST")).toHaveLength(1));
      expect(sentBody(fetch, "POST")).toEqual({
        key: "fedc-sample",
        type: "FEDC",
        title: "FEDC Sample",
        body: {
          milestones: [
            { id: 1, title: "Regulation", items: [{ id: "q1", number: "1.1", text: "Looks at the speaker" }, { id: "q2", number: "1.2", text: "Stays calm" }] },
            { id: 2, title: "Engaging", items: [{ id: "q3", number: "2.1", text: "Smiles back" }] },
          ],
        },
      });
      expect(await screen.findByRole("table")).toBeInTheDocument();
      expect(toast.items.map((item) => item.message)).toContain(InstrumentText.CREATED);
    });

    it("keeps Create off until everything is written, and says what is missing once a field was touched", async () => {
      const fetch = mockApi({ [LIST]: [ok([])] });
      renderAs();
      const dialog = await open();
      const save = () => within(dialog).getByRole("button", { name: InstrumentText.SAVE });

      expect(save()).toBeDisabled();
      await fill(dialog, "k", "T");
      expect(save()).not.toBeDisabled();
      await type(dialog, `${InstrumentText.QUESTION_LABEL} 1.1`, "");

      expect(await within(dialog).findByText(InstrumentText.QUESTION_REQUIRED)).toBeInTheDocument();
      expect(save()).toBeDisabled();
      await type(dialog, `${InstrumentText.MILESTONE_TITLE_LABEL} 1`, "");
      expect(await within(dialog).findByText(InstrumentText.MILESTONE_REQUIRED)).toBeInTheDocument();
      expect(calls(fetch, "POST")).toHaveLength(0);
    });

    it("adds, moves and removes questions and milestones, and keeps one of each", async () => {
      mockApi({ [LIST]: [ok([])] });
      renderAs();
      const dialog = await open();
      await fill(dialog, "k", "T");
      const remove = (n: string) => within(dialog).getByRole("button", { name: `${InstrumentText.REMOVE}: ${InstrumentText.QUESTION_LABEL} ${n}` });

      expect(remove("1.1")).toBeDisabled();
      await userEvent.click(within(dialog).getByRole("button", { name: `${InstrumentText.ADD_QUESTION}: ${InstrumentText.MILESTONE_LABEL} 1` }));
      await type(dialog, `${InstrumentText.QUESTION_LABEL} 1.2`, "Second");
      await act(dialog, InstrumentText.MOVE_UP, `${InstrumentText.QUESTION_LABEL} 1.2`);
      expect(within(dialog).getByLabelText(`${InstrumentText.QUESTION_LABEL} 1.1`)).toHaveValue("Second");
      expect(within(dialog).getByLabelText(`${InstrumentText.QUESTION_LABEL} 1.2`)).toHaveValue("Looks at the speaker");
      expect(within(dialog).getByRole("button", { name: `${InstrumentText.MOVE_UP}: ${InstrumentText.QUESTION_LABEL} 1.1` })).toBeDisabled();

      await userEvent.click(remove("1.1"));
      expect(within(dialog).queryByLabelText(`${InstrumentText.QUESTION_LABEL} 1.2`)).toBeNull();
      expect(within(dialog).getByLabelText(`${InstrumentText.QUESTION_LABEL} 1.1`)).toHaveValue("Looks at the speaker");

      await userEvent.click(within(dialog).getByRole("button", { name: InstrumentText.ADD_MILESTONE }));
      expect(within(dialog).getByLabelText(`${InstrumentText.MILESTONE_TITLE_LABEL} 2`)).toBeInTheDocument();
      const removeMilestone = within(dialog).getAllByRole("button", { name: InstrumentText.REMOVE }).filter((button) => !button.hasAttribute("aria-label"));
      await userEvent.click(removeMilestone[0]!);
      expect(within(dialog).queryByLabelText(`${InstrumentText.MILESTONE_TITLE_LABEL} 2`)).toBeNull();
      expect(within(dialog).getAllByRole("button", { name: InstrumentText.REMOVE }).filter((button) => !button.hasAttribute("aria-label"))[0]).toBeDisabled();
    });

    it("limits and counts every text", async () => {
      mockApi({ [LIST]: [ok([])] });
      renderAs();
      const dialog = await open();

      expect(within(dialog).getByLabelText(InstrumentText.KEY_LABEL)).toHaveAttribute("maxlength", String(LIMITS.OBSERVATION_KEY_MAX));
      expect(within(dialog).getByLabelText(InstrumentText.TITLE_LABEL)).toHaveAttribute("maxlength", String(LIMITS.OBSERVATION_TITLE_MAX));
      expect(within(dialog).getByLabelText(`${InstrumentText.MILESTONE_TITLE_LABEL} 1`)).toHaveAttribute("maxlength", String(LIMITS.OBSERVATION_MILESTONE_TITLE_MAX));
      expect(within(dialog).getByLabelText(`${InstrumentText.QUESTION_LABEL} 1.1`)).toHaveAttribute("maxlength", String(LIMITS.OBSERVATION_ITEM_TEXT_MAX));
      expect(within(dialog).getByText(`0/${LIMITS.OBSERVATION_KEY_MAX}`)).toBeInTheDocument();
    });

    it("shows what the server refused and keeps the dialog", async () => {
      mockApi({ [LIST]: [ok([]), { status: 409, body: { errors: "The key belongs to another type of instrument" } }] });
      renderAs();
      const dialog = await open();

      await fill(dialog, "k", "T");
      await userEvent.click(within(dialog).getByRole("button", { name: InstrumentText.SAVE }));

      expect(await within(dialog).findByText("The key belongs to another type of instrument")).toBeInTheDocument();
    });
  });

  describe("changing one", () => {
    it("opens a draft with its questions, keeps the key fixed, and sends the changes to that draft", async () => {
      const changed = { ...draft, title: "FEDC Sample v2" };
      const fetch = mockApi({ [LIST]: [ok([published, draft])], [observationDefinitionPath(draft.id)]: [ok(changed)] });
      renderAs();
      const dialog = await openMenu(draft, InstrumentText.EDIT);

      expect(within(dialog).getByLabelText(InstrumentText.KEY_LABEL)).toBeDisabled();
      expect(within(dialog).getByLabelText(InstrumentText.KEY_LABEL)).toHaveValue("fedc-sample");
      expect(within(dialog).getByLabelText(`${InstrumentText.QUESTION_LABEL} 1.2`)).toHaveValue("Stays calm");
      await type(dialog, InstrumentText.TITLE_LABEL, "FEDC Sample v2");
      await userEvent.click(within(dialog).getByRole("button", { name: InstrumentText.SAVE_CHANGES }));

      await vi.waitFor(() => expect(calls(fetch, "PUT")).toHaveLength(1));
      expect(sentBody(fetch, "PUT")).toEqual({ title: "FEDC Sample v2", body: fedcBody() });
      expect(calls(fetch, "POST")).toHaveLength(0);
      expect(toast.items.map((item) => item.message)).toContain(InstrumentText.UPDATED);
      expect(bodyRows().map((row) => cells(row)[0])).toContain("FEDC Sample v2");
    });

    it("offers Edit on a draft and New Version on a published one, never the other way round", async () => {
      mockApi({ [LIST]: [ok([published, draft])] });
      renderAs();

      await userEvent.click(await screen.findByRole("button", { name: `${InstrumentText.ROW_ACTIONS}: ${draft.title} v${draft.version}` }));
      expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual([InstrumentText.EDIT, InstrumentText.PUBLISH]);
      await userEvent.keyboard("{Escape}");
      await userEvent.click(screen.getByRole("button", { name: `${InstrumentText.ROW_ACTIONS}: ${published.title} v${published.version}` }));
      expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual([InstrumentText.NEW_VERSION]);
    });

    it("makes the next version from a published one: same key, same question ids, new ones added after", async () => {
      const fetch = mockApi({ [LIST]: [ok([published]), { status: 201, body: { data: draft } }] });
      renderAs();
      const dialog = await openMenu(published, InstrumentText.NEW_VERSION);

      expect(within(dialog).getByLabelText(InstrumentText.KEY_LABEL)).toBeDisabled();
      await userEvent.click(within(dialog).getByRole("button", { name: `${InstrumentText.ADD_QUESTION}: ${InstrumentText.MILESTONE_LABEL} 2` }));
      await type(dialog, `${InstrumentText.QUESTION_LABEL} 2.2`, "Shares a toy");
      await userEvent.click(within(dialog).getByRole("button", { name: InstrumentText.SAVE }));

      await vi.waitFor(() => expect(calls(fetch, "POST")).toHaveLength(1));
      const sent = sentBody(fetch, "POST");
      expect(sent.key).toBe("fedc-sample");
      expect(sent.body.milestones[0].items.map((item: { id: string }) => item.id)).toEqual(["a", "b"]);
      expect(sent.body.milestones[1].items).toEqual([
        { id: "c", number: "2.1", text: "Smiles back" },
        { id: "q1", number: "2.2", text: "Shares a toy" },
      ]);
    });
  });

  describe("publishing", () => {
    it("asks first, and a published version offers only a new version afterwards", async () => {
      const fetch = mockApi({ [LIST]: [ok([published, draft])], [observationPublishPath(draft.id)]: [ok({ ...draft, published: true, published_at: "2026-11-03T01:00:00Z" })] });
      renderAs();
      await screen.findByRole("table");

      await userEvent.click(screen.getByRole("button", { name: `${InstrumentText.ROW_ACTIONS}: FEDC Sample v2` }));
      await userEvent.click(screen.getByRole("menuitem", { name: InstrumentText.PUBLISH }));
      await vi.waitFor(() => expect(confirm.request).not.toBeNull());
      expect(calls(fetch, "POST")).toHaveLength(0);
      confirm.answer(true);

      await vi.waitFor(() => expect(calls(fetch, "POST")).toHaveLength(1));
      await vi.waitFor(() => expect(toast.items.map((item) => item.message)).toContain(InstrumentText.PUBLISHED_TOAST));
      await userEvent.click(screen.getByRole("button", { name: `${InstrumentText.ROW_ACTIONS}: FEDC Sample v2` }));
      expect(screen.getAllByRole("menuitem").map((item) => item.textContent)).toEqual([InstrumentText.NEW_VERSION]);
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

      await vi.waitFor(() => expect(cells(bodyRows()[0]!)[4]).toBe(InstrumentText.PUBLISHED));
    });
  });
});
