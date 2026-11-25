import { cleanup, render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { iepNarrativeTemplateActivePath, iepNarrativeTemplatePath, iepNarrativeTemplatesPath } from "#lib/constants/api.ts";
import { IepNarrativeText } from "#lib/constants/copy.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import { appendNarrative, suggestedScores } from "#lib/utils/iep-narrative.ts";
import { mockApi, ok, type FakeReply } from "./academic-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));

const { default: Insert } = await import("#lib/components/iep/IepNarrativeInsert.svelte");

const item = (id: string, score: number, title: string, text: string, over: Record<string, unknown> = {}) => ({ id, score, title, text, position: 1, is_active: true, version: 1, ...over });
const A = "a1a10000-0000-4000-8000-000000000001";
const B = "a1a10000-0000-4000-8000-000000000002";
const LIST = iepNarrativeTemplatesPath({ includeInactive: true });
const SNAPSHOT = { goals: [{ latest_score: 2 }] } as never;
const open = async (list: FakeReply[], extra: Record<string, FakeReply[]> = {}, oninsert = vi.fn()) => {
  const fetch = mockApi({ [LIST]: list, ...extra });
  render(Insert, { snapshot: SNAPSHOT, oninsert });
  await userEvent.click(screen.getByRole("button", { name: IepNarrativeText.INSERT }));
  return { fetch, oninsert };
};
const calls = (fetch: ReturnType<typeof vi.fn>, method: string) => fetch.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === method);
const body = (fetch: ReturnType<typeof vi.fn>, method: string) => JSON.parse(String((calls(fetch, method)[0]![1] as RequestInit).body));

afterEach(() => {
  toast.clear();
  cleanup();
  vi.restoreAllMocks();
});

describe("the words for a narrative, put in and kept apart from what is written", () => {
  it("goes below what is written, and stands alone when nothing is", () => {
    expect(appendNarrative("", "  Words.  ")).toBe("Words.");
    expect(appendNarrative("  Written.  ", "Words.")).toBe("Written.\n\nWords.");
  });

  it("suggests the scores the goals ended on, each once, the lowest first", () => {
    expect(suggestedScores({ goals: [{ latest_score: 4 }, { latest_score: 2 }, { latest_score: 4 }] } as never)).toEqual([2, 4]);
    expect(suggestedScores(undefined)).toEqual([]);
  });
});

describe("the words of the teacher for each score, in the dialog that inserts them", () => {
  it("opens on the score the goals ended on, lists only the texts of that score, and inserts the chosen one", async () => {
    const { oninsert } = await open([ok({ items: [item(A, 2, "Emerging", "Ananda mulai menunjukkan kemampuan."), item(B, 4, "Consistent", "Konsisten.")] })]);

    expect(await screen.findByRole("radio", { name: /Emerging/ })).toBeInTheDocument();
    expect(screen.queryByRole("radio", { name: /Consistent/ })).toBeNull();
    expect(screen.getByRole("button", { name: IepNarrativeText.INSERT_CONFIRM })).toBeDisabled();
    await userEvent.click(screen.getByRole("radio", { name: /Emerging/ }));
    await userEvent.click(screen.getByRole("button", { name: IepNarrativeText.INSERT_CONFIRM }));

    expect(oninsert).toHaveBeenCalledWith("Ananda mulai menunjukkan kemampuan.");
  });

  it("says when the teacher has no text for the score yet", async () => {
    await open([ok({ items: [] })]);

    expect(await screen.findByText(IepNarrativeText.NO_TEXT)).toBeInTheDocument();
  });

  it("adds a text to the score with Save off until the title and the words are written, and counts them", async () => {
    const created = item(A, 2, "Emerging", "More often.");
    const { fetch } = await open([ok({ items: [] }), ok({ items: [created] })], { [iepNarrativeTemplatesPath()]: [{ status: 201, body: { data: created } }] });

    await userEvent.click(await screen.findByRole("button", { name: IepNarrativeText.ADD }));
    expect(screen.getByRole("button", { name: IepNarrativeText.SAVE })).toBeDisabled();
    expect(screen.getByText(`0/${LIMITS.IEP_NARRATIVE_TITLE_MAX}`)).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(IepNarrativeText.TITLE_LABEL), "Emerging");
    await userEvent.type(screen.getByLabelText(IepNarrativeText.TEXT_LABEL), "More often.");
    await userEvent.click(screen.getByRole("button", { name: IepNarrativeText.SAVE }));

    await vi.waitFor(() => expect(calls(fetch, "POST")).toHaveLength(1));
    expect(body(fetch, "POST")).toEqual({ score: 2, title: "Emerging", text: "More often." });
    expect(await screen.findByRole("radio", { name: /Emerging/ })).toBeInTheDocument();
  });

  it("edits the chosen text with the version that was read, with Save off until something changed, and tells why the server refuses", async () => {
    const { fetch } = await open([ok({ items: [item(A, 2, "First", "Old words.")] }), ok({ items: [item(A, 2, "First", "Old words.")] })], { [iepNarrativeTemplatePath(A)]: [{ status: 409, body: { errors: "This score already has a text with this title" } }] });

    await userEvent.click(await screen.findByRole("radio", { name: /First/ }));
    await userEvent.click(screen.getByRole("button", { name: IepNarrativeText.EDIT }));
    expect(screen.getByRole("button", { name: IepNarrativeText.SAVE })).toBeDisabled();
    await userEvent.clear(screen.getByLabelText(IepNarrativeText.TEXT_LABEL));
    await userEvent.type(screen.getByLabelText(IepNarrativeText.TEXT_LABEL), "New words.");
    await userEvent.click(screen.getByRole("button", { name: IepNarrativeText.SAVE }));

    await vi.waitFor(() => expect(calls(fetch, "PUT")).toHaveLength(1));
    expect(body(fetch, "PUT")).toEqual({ title: "First", text: "New words.", expected_version: 1 });
    await vi.waitFor(() => expect(toast.items.map((entry) => entry.message)).toContain("This score already has a text with this title"));
  });

  it("puts a text away and brings it back, and a text that is off cannot be inserted", async () => {
    const off = item(B, 2, "Last", "Words.", { is_active: false, version: 2 });
    const { fetch } = await open([ok({ items: [item(B, 2, "Last", "Words.")] }), ok({ items: [off] })], { [iepNarrativeTemplateActivePath(B)]: [ok(off)] });

    await userEvent.click(await screen.findByRole("radio", { name: /Last/ }));
    await userEvent.click(screen.getByRole("button", { name: IepNarrativeText.TURN_OFF }));

    await vi.waitFor(() => expect(calls(fetch, "PUT")).toHaveLength(1));
    expect(body(fetch, "PUT")).toEqual({ is_active: false, expected_version: 1 });
    await userEvent.click(await screen.findByRole("radio", { name: /Last \(Off\)/ }));
    expect(screen.getByRole("button", { name: IepNarrativeText.TURN_ON })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: IepNarrativeText.INSERT_CONFIRM })).toBeDisabled();
  });
});
