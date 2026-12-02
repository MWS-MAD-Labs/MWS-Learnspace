import { cleanup, render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { iepNarrativeTemplatePath, iepNarrativeTemplatesPath } from "#lib/constants/api.ts";
import { IepNarrativeText } from "#lib/constants/copy.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { Route } from "#lib/constants/routes.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import { suggestedScores } from "#lib/utils/iep-narrative.ts";
import { fillTokens, narrativeValues, NarrativeToken } from "#lib/utils/iep-narrative-tokens.ts";
import { mockApi, ok, type FakeReply } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";

const { goto } = vi.hoisted(() => ({ goto: vi.fn() }));
vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto, afterNavigate: () => undefined }));
vi.mock("$app/state", () => ({ page: { params: {}, url: new URL("http://app.test/iep/narratives") } }));

const { default: Insert } = await import("#lib/components/iep/IepNarrativeInsert.svelte");
const { default: NarrativesPage } = await import("../routes/(app)/narrative-texts/iep/+page.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");

const item = (score: number, text: string, version = 1) => ({ score, text, version });
const LIST = iepNarrativeTemplatesPath();
const WRITER = [Permission.USE, Permission.IEP_READ, Permission.IEP_WRITE];
const calls = (fetch: ReturnType<typeof vi.fn>, method: string) => fetch.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === method);
const body = (fetch: ReturnType<typeof vi.fn>, method: string) => JSON.parse(String((calls(fetch, method)[0]![1] as RequestInit).body));
const card = (score: string) => within(screen.getByRole("heading", { name: new RegExp(`^${score} `) }).closest("section")!);

afterEach(() => {
  toast.clear();
  cleanup();
  goto.mockReset();
  session.user = null;
  vi.restoreAllMocks();
});

describe("the words for a narrative, put in and kept apart from what is written", () => {
  it("goes in at once when nothing is written, and replaces what is written only after asking", async () => {
    mockApi({ [LIST]: [ok({ items: [item(2, "Emerging words.")] })] });
    const oninsert = vi.fn();
    render(Insert, { snapshot: { goals: [{ latest_score: 2 }] } as never, current: "Developing words.", oninsert });
    await userEvent.click(screen.getByRole("button", { name: IepNarrativeText.INSERT }));
    await userEvent.click(await screen.findByRole("button", { name: "Insert" }));

    // Something is written: it asks, and says no word has gone in until the answer is yes.
    await vi.waitFor(() => expect(confirm.request).not.toBeNull());
    expect(confirm.request!.title).toBe("Replace What Is Written?");
    expect(oninsert).not.toHaveBeenCalled();
    confirm.answer(false);
    await Promise.resolve();
    expect(oninsert).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: "Insert" }));
    await vi.waitFor(() => expect(confirm.request).not.toBeNull());
    confirm.answer(true);
    await vi.waitFor(() => expect(oninsert).toHaveBeenCalledWith("Emerging words."));
  });

  it("does not ask when the box is empty", async () => {
    mockApi({ [LIST]: [ok({ items: [item(2, "Emerging words.")] })] });
    const oninsert = vi.fn();
    render(Insert, { snapshot: { goals: [{ latest_score: 2 }] } as never, current: "  ", oninsert });
    await userEvent.click(screen.getByRole("button", { name: IepNarrativeText.INSERT }));
    await userEvent.click(await screen.findByRole("button", { name: "Insert" }));

    expect(oninsert).toHaveBeenCalledWith("Emerging words.");
    expect(confirm.request).toBeNull();
  });

  it("suggests the scores the goals ended on, each once, the lowest first", () => {
    expect(suggestedScores({ goals: [{ latest_score: 4 }, { latest_score: 2 }, { latest_score: 4 }] } as never)).toEqual([2, 4]);
    expect(suggestedScores(undefined)).toEqual([]);
  });
});

const REPORT = {
  student: { full_name: "Seira Putri" },
  class_label: "Grade 1 D",
  se_teachers: ["Bu Sari", "Pak Dani"],
  student_words: {
    nick_name: "Seira",
    homeroom_teachers: ["Bu Wali Kelas"],
    supporting_homeroom_teachers: [],
    subject_teachers: [{ subject: "Math", name: "Pak Math" }, { subject: "Art", name: "Bu Art" }],
    principal: "Pak Kepala",
    se_head: "Bu Koordinator",
    guardians: [{ name: "Sari", relationship: "MOTHER" as const }, { name: "Dani", relationship: "FATHER" as const }, { name: "Rina", relationship: "GUARDIAN" as const }],
  },
};

const open = async (list: FakeReply[], snapshot: unknown = { goals: [{ latest_score: 2 }] }, oninsert = vi.fn()) => {
  const fetch = mockApi({ [LIST]: list });
  render(Insert, { snapshot: snapshot as never, oninsert });
  await userEvent.click(screen.getByRole("button", { name: IepNarrativeText.INSERT }));
  return { fetch, oninsert };
};

describe("the page of the texts of the teacher", () => {
  const show = (list: FakeReply[], extra: Record<string, FakeReply[]> = {}) => {
    session.user = validMe({ permissions: WRITER });
    const fetch = mockApi({ [LIST]: list, ...extra });
    render(NarrativesPage);
    return fetch;
  };

  it("shows a card for each of the five scores with the text written for it, and an empty one for the rest", async () => {
    show([ok({ items: [item(2, "Ananda mulai menunjukkan kemampuan.")] })]);

    await screen.findByRole("heading", { name: "2 (Emerging)" });
    expect(screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent)).toEqual(["Words About the Student", "1 (Not Yet Observed)", "2 (Emerging)", "3 (Developing)", "4 (Consistent)", "5 (Independent)"]);
    // The words that may be put in a text are told once above the cards, with what each becomes.
    expect(screen.getByText("{homeroom_teacher}")).toBeInTheDocument();
    expect(screen.getByText("Full Name")).toBeInTheDocument();
    expect(card("2").getByLabelText(IepNarrativeText.TEXT_LABEL)).toHaveValue("Ananda mulai menunjukkan kemampuan.");
    expect(card("3").getByLabelText(IepNarrativeText.TEXT_LABEL)).toHaveValue("");
    expect(card("3").getByText(`0/${LIMITS.IEP_NARRATIVE_TEMPLATE_MAX}`)).toBeInTheDocument();
  });

  it("writes a text for the first time with Save off until something is written, and without a version", async () => {
    const fetch = show([ok({ items: [] }), ok({ items: [item(3, "More often.")] })], { [iepNarrativeTemplatePath(3)]: [ok(item(3, "More often."))] });
    await screen.findByRole("heading", { name: "3 (Developing)" });

    // Save is the one of the bar, which is there only when something was written.
    expect(screen.queryByRole("button", { name: IepNarrativeText.SAVE })).toBeNull();
    expect(card("3").getByRole("button", { name: IepNarrativeText.CLEAR })).toBeDisabled();
    await userEvent.type(card("3").getByLabelText(IepNarrativeText.TEXT_LABEL), "More often.");
    await userEvent.click(screen.getByRole("button", { name: IepNarrativeText.SAVE }));

    await vi.waitFor(() => expect(calls(fetch, "PUT")).toHaveLength(1));
    expect(body(fetch, "PUT")).toEqual({ text: "More often." });
    await vi.waitFor(() => expect(card("3").getByRole("button", { name: IepNarrativeText.CLEAR })).toBeEnabled());
  });

  it("changes a text with the version that was read, and tells why the server refuses", async () => {
    const fetch = show([ok({ items: [item(1, "Old words.", 4)] }), ok({ items: [item(1, "Old words.", 5)] })], { [iepNarrativeTemplatePath(1)]: [{ status: 409, body: { errors: "The data changed, reload and try again" } }] });
    await screen.findByRole("heading", { name: "1 (Not Yet Observed)" });

    expect(screen.queryByRole("button", { name: IepNarrativeText.SAVE })).toBeNull();
    await userEvent.type(card("1").getByLabelText(IepNarrativeText.TEXT_LABEL), " More.");
    await userEvent.click(screen.getByRole("button", { name: IepNarrativeText.SAVE }));

    await vi.waitFor(() => expect(calls(fetch, "PUT")).toHaveLength(1));
    expect(body(fetch, "PUT")).toEqual({ text: "Old words. More.", expected_version: 4 });
    await vi.waitFor(() => expect(toast.items.map((entry) => entry.message).join()).toContain("The data changed, reload and try again"));
  });

  it("saves every card that was changed with the one Save of the bar, each with its own version, and Cancel brings the saved words back", async () => {
    const fetch = show([ok({ items: [item(1, "One.", 2), item(2, "Two.", 7)] }), ok({ items: [item(1, "One more.", 3), item(2, "Two more.", 8)] })], {
      [iepNarrativeTemplatePath(1)]: [ok(item(1, "One more.", 3))],
      [iepNarrativeTemplatePath(2)]: [ok(item(2, "Two more.", 8))],
    });
    await screen.findByRole("heading", { name: "2 (Emerging)" });

    await userEvent.type(card("1").getByLabelText(IepNarrativeText.TEXT_LABEL), " more.");
    await userEvent.type(card("2").getByLabelText(IepNarrativeText.TEXT_LABEL), " more.");
    expect(screen.getByText("2 texts changed")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: IepNarrativeText.SAVE })).toHaveLength(1);
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(card("1").getByLabelText(IepNarrativeText.TEXT_LABEL)).toHaveValue("One.");
    expect(screen.queryByRole("button", { name: IepNarrativeText.SAVE })).toBeNull();

    await userEvent.type(card("1").getByLabelText(IepNarrativeText.TEXT_LABEL), " more.");
    await userEvent.type(card("2").getByLabelText(IepNarrativeText.TEXT_LABEL), " more.");
    await userEvent.click(screen.getByRole("button", { name: IepNarrativeText.SAVE }));

    await vi.waitFor(() => expect(calls(fetch, "PUT")).toHaveLength(2));
    expect(calls(fetch, "PUT").map(([, init]) => JSON.parse(String((init as RequestInit).body)))).toEqual([{ text: "One. more.", expected_version: 2 }, { text: "Two. more.", expected_version: 7 }]);
  });

  it("keeps what was typed in a card that did not save, and says how many went", async () => {
    show([ok({ items: [item(1, "One.", 2), item(2, "Two.", 7)] }), ok({ items: [item(1, "One!", 3), item(2, "Two.", 9)] })], {
      [iepNarrativeTemplatePath(1)]: [ok(item(1, "One!", 3))],
      [iepNarrativeTemplatePath(2)]: [{ status: 409, body: { errors: "The data changed, reload and try again" } }],
    });
    await screen.findByRole("heading", { name: "2 (Emerging)" });

    await userEvent.clear(card("1").getByLabelText(IepNarrativeText.TEXT_LABEL));
    await userEvent.type(card("1").getByLabelText(IepNarrativeText.TEXT_LABEL), "One!");
    await userEvent.clear(card("2").getByLabelText(IepNarrativeText.TEXT_LABEL));
    await userEvent.type(card("2").getByLabelText(IepNarrativeText.TEXT_LABEL), "Mine.");
    await userEvent.click(screen.getByRole("button", { name: IepNarrativeText.SAVE }));

    await vi.waitFor(() => expect(toast.items.map((entry) => entry.message).join()).toContain("1 saved, 1 failed"));
    expect(card("2").getByLabelText(IepNarrativeText.TEXT_LABEL)).toHaveValue("Mine.");
  });

  it("clears a text that was written", async () => {
    const fetch = show([ok({ items: [item(5, "Words.")] }), ok({ items: [] })], { [iepNarrativeTemplatePath(5)]: [ok(true)] });
    await screen.findByRole("heading", { name: "5 (Independent)" });

    await userEvent.click(card("5").getByRole("button", { name: IepNarrativeText.CLEAR }));

    await vi.waitFor(() => expect(calls(fetch, "DELETE")).toHaveLength(1));
    await vi.waitFor(() => expect(card("5").getByLabelText(IepNarrativeText.TEXT_LABEL)).toHaveValue(""));
  });

  it("goes home for someone who does not write the IEP", async () => {
    session.user = validMe({ permissions: [Permission.USE, Permission.IEP_READ] });
    mockApi({ [LIST]: [ok({ items: [] })] });
    render(NarrativesPage);

    await vi.waitFor(() => expect(goto).toHaveBeenCalledWith(Route.HOME, { replaceState: true }));
    expect(screen.queryByRole("heading", { name: IepNarrativeText.TITLE })).toBeNull();
  });
});

describe("the dialog that inserts the text of a score", () => {
  it("chooses the score the goals ended on, shows the text of each score, and inserts the chosen one", async () => {
    const { oninsert } = await open([ok({ items: [item(2, "Ananda mulai menunjukkan kemampuan."), item(4, "Konsisten.")] })]);

    expect(await screen.findByRole("radio", { name: /\(Suggested\)/ })).toBeChecked();
    expect(screen.getByText("Konsisten.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: IepNarrativeText.INSERT_CONFIRM }));

    expect(oninsert).toHaveBeenCalledWith("Ananda mulai menunjukkan kemampuan.");
  });

  it("cannot choose a score without a text, and says it is not written yet", async () => {
    const { oninsert } = await open([ok({ items: [item(4, "Konsisten.")] })]);

    expect(await screen.findByRole("radio", { name: /Consistent/ })).toBeEnabled();
    expect(screen.getByRole("radio", { name: /Emerging/ })).toBeDisabled();
    expect(screen.getAllByText(IepNarrativeText.NOT_WRITTEN)).toHaveLength(4);
    expect(screen.getByRole("button", { name: IepNarrativeText.INSERT_CONFIRM })).toBeDisabled();
    await userEvent.click(screen.getByRole("radio", { name: /Consistent/ }));
    await userEvent.click(screen.getByRole("button", { name: IepNarrativeText.INSERT_CONFIRM }));
    expect(oninsert).toHaveBeenCalledWith("Konsisten.");
  });

  it("puts the words of the student in place of the tokens of the text it inserts, and has no way to the page of the texts", async () => {
    const fetch = mockApi({ [LIST]: [ok({ items: [item(2, "{nick_name} is kind to the friends of {class}, {student_name}. {mother} is proud.")] })] });
    const oninsert = vi.fn();
    render(Insert, { snapshot: { goals: [{ latest_score: 2 }] } as never, values: narrativeValues(REPORT, "October 2026"), oninsert });
    await userEvent.click(screen.getByRole("button", { name: IepNarrativeText.INSERT }));

    expect(fetch).toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: /Edit My Texts/ })).toBeNull();
    await userEvent.click(await screen.findByRole("button", { name: IepNarrativeText.INSERT_CONFIRM }));
    expect(oninsert).toHaveBeenCalledWith("Seira is kind to the friends of Grade 1 D, Seira Putri. Ibu Sari is proud.");
  });
});

describe("the tokens of a text", () => {
  const values = narrativeValues(REPORT, "October 2026");
  const none = narrativeValues({ ...REPORT, class_label: null, student_words: { ...REPORT.student_words, guardians: [], homeroom_teachers: [], principal: null } }, "October 2026");

  it("takes the nickname, the class, the teachers, the heads and the family of the student, with their greeting", () => {
    expect(values[NarrativeToken.NICK_NAME]).toBe("Seira");
    expect(values[NarrativeToken.SE_TEACHER]).toBe("Bu Sari, Pak Dani");
    expect(values[NarrativeToken.HOMEROOM]).toBe("Bu Wali Kelas");
    expect(values[NarrativeToken.SUBJECT_TEACHERS]).toBe("Pak Math (Math)\nBu Art (Art)");
    expect(values[NarrativeToken.PRINCIPAL]).toBe("Pak Kepala");
    expect([values[NarrativeToken.MOTHER], values[NarrativeToken.FATHER], values[NarrativeToken.GUARDIAN]]).toEqual(["Ibu Sari", "Bapak Dani", "Wali Rina"]);
    expect(values[NarrativeToken.PARENTS]).toBe("Ibu Sari, Bapak Dani dan Wali Rina");
  });

  it("does not say the greeting twice when the name already has it", () => {
    const named = narrativeValues({ ...REPORT, student_words: { ...REPORT.student_words, guardians: [{ name: "Ibu Rina", relationship: "MOTHER" }] } }, "October 2026");

    expect(named[NarrativeToken.MOTHER]).toBe("Ibu Rina");
  });

  it("replaces every one of a token, and the teacher of a subject whatever the case of the subject", () => {
    expect(fillTokens("{nick_name} and {nick_name} in {class}", values)).toBe("Seira and Seira in Grade 1 D");
    expect(fillTokens("{subject_teacher:math} and {subject_teacher: ART }", values)).toBe("Pak Math and Bu Art");
  });

  it("leaves a token with nothing to put, a subject the class has not and a token it does not know", () => {
    expect(fillTokens("{class} {mother} {homeroom_teacher} {principal}", none)).toBe("{class} {mother} {homeroom_teacher} {principal}");
    expect(fillTokens("{subject_teacher:Music} {nickname}", values)).toBe("{subject_teacher:Music} {nickname}");
  });
});

