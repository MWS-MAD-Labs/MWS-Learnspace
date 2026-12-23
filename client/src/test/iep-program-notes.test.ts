import { cleanup, render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { iepCatalogPath, iepProgramNotePath, iepProgramNoteResolvePath, iepProgramNotesPath, iepProgramPath, iepStudentProgramsPath } from "#lib/constants/api.ts";
import { IepNoteText, IepProgramText } from "#lib/constants/copy.ts";
import { IepProgramSection, IepProgramStatus } from "#lib/constants/iep-program.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { BadgeTone } from "#lib/constants/ui.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import { canMarkDone, canResolveNotes, doneWaits, isReviewing, openNotes, programCommands, sectionChoices } from "#lib/utils/iep-program.ts";
import type { IepProgram } from "#lib/validation/iep-program.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";
import { IEP_STUDENT_ID } from "./iep-fixtures.ts";
import { CATALOG, PROGRAM_ID, REQUIRED, completeContent, iepProgram, programList } from "./iep-program-fixtures.ts";

vi.mock("$app/navigation", () => ({ goto: vi.fn(), afterNavigate: () => undefined }));
vi.mock("$app/state", () => ({ page: { params: { id: "5d2c0000-0000-4000-8000-000000000001" }, url: new URL("http://app.test/iep") } }));

const { default: ProgramPage } = await import("../routes/(app)/iep/students/[id]/plan-iep/+page.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");

const WRITER = [Permission.USE, Permission.IEP_READ, Permission.IEP_WRITE];
const MANAGER = [Permission.USE, Permission.IEP_READ, Permission.IEP_MANAGE];
const ME = "rina@millennia21.id";
const NOTE_ID = "a1b20000-0000-4000-8000-000000000001";
const note = (over: Partial<IepProgram["notes"][number]> = {}) => ({ id: NOTE_ID, section: IepProgramSection.IDENTITY, text: "Say why he needs an IEP", author: ME, created_at: "2026-12-20T03:00:00.000Z", resolved_at: null, ...over });
const inReview = (over: Partial<IepProgram> = {}) => iepProgram({ status: IepProgramStatus.IN_REVIEW, content: completeContent(), done_sections: REQUIRED, can_write: false, can_manage: true, submitted_at: "2026-12-18T03:00:00.000Z", ...over });
const draft = (over: Partial<IepProgram> = {}) => iepProgram({ content: completeContent(), ...over });

const open = async (program: IepProgram, permissions: string[], more: Record<string, unknown[]> = {}) => {
  session.user = validMe({ permissions, email: ME });
  const fetch = mockApi({ [iepStudentProgramsPath(IEP_STUDENT_ID)]: [ok(programList())], [iepCatalogPath()]: [ok({ items: CATALOG })], [iepProgramPath(PROGRAM_ID)]: [ok(program)], ...more } as never);
  render(ProgramPage);
  await screen.findByRole("heading", { name: IepProgramText.TITLE });
  return fetch;
};
const button = (name: string) => screen.queryByRole("button", { name });
const actions = () => button(`Student Identity ${IepProgramText.SECTION_ACTIONS}`);

afterEach(() => {
  session.user = null;
  toast.clear();
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("the notes of a Plan IEP, by who looks at it", () => {
  it.each([
    ["the coordinator in review", inReview(), true, true],
    ["the coordinator of an approved IEP", inReview({ status: IepProgramStatus.APPROVED }), false, false],
    ["the coordinator of a draft", draft({ can_write: false, can_manage: true }), false, false],
    ["the SE teacher of a draft", draft(), false, true],
    ["the SE teacher while it is reviewed", inReview({ can_manage: false }), false, false],
    ["a reader", inReview({ can_manage: false }), false, false],
  ])("%s", (_who, program, adds, resolves) => {
    expect(isReviewing(program)).toBe(adds);
    expect(canResolveNotes(program)).toBe(resolves);
  });

  it("holds back Approve while a note is open, and not once it is resolved", () => {
    const waits = (program: IepProgram) => programCommands(program).map((offer) => offer.waits);
    expect(waits(inReview({ notes: [note()] }))).toEqual([undefined, IepProgramText.APPROVE_WAITS]);
    expect(waits(inReview({ notes: [note({ resolved_at: "2026-12-21T03:00:00.000Z" })] }))).toEqual([undefined, undefined]);
  });

  it("holds back Done on the section of an open note, and the last Done while any note is open", () => {
    const one = draft({ notes: [note()] });
    expect(doneWaits(one, IepProgramSection.IDENTITY)).toBe(IepProgramText.DONE_WAITS);
    expect(canMarkDone(one, IepProgramSection.HOME)).toBe(true);
    const last = draft({ done_sections: REQUIRED.filter((key) => key !== IepProgramSection.HOME), notes: [note({ section: IepProgramSection.TEAM })] });
    expect(doneWaits(last, IepProgramSection.HOME)).toBe(IepProgramText.SEND_WAITS);
    expect(openNotes(last)).toHaveLength(1);
  });

  it("marks a section with an open note before one that is Done", () => {
    const tones = sectionChoices(inReview({ notes: [note()] }), IepProgramSection.IDENTITY).map((choice) => choice.mark?.tone);
    expect(tones[0]).toBe(BadgeTone.WARNING);
    expect(tones[2]).toBe(BadgeTone.SUCCESS);
    expect(tones[8]).toBeUndefined();
  });
});

describe("a Plan IEP with the coordinator", () => {
  it("has a bar with when it was sent, and Return and Approve in it", async () => {
    await open(inReview(), MANAGER);
    const bar = within(screen.getByRole("region", { name: IepProgramText.REVIEW }));
    expect(bar.getByText(`${IepProgramText.SENT_ON} 18 Dec`)).toBeInTheDocument();
    expect(bar.getByRole("button", { name: IepProgramText.RETURN })).toBeEnabled();
    expect(bar.getByRole("button", { name: IepProgramText.APPROVE })).toBeEnabled();
  });

  it("writes a note on the section shown, with Save off until it has words, and then holds back Approve", async () => {
    const fetch = await open(inReview(), MANAGER, { [iepProgramNotesPath(PROGRAM_ID)]: [{ status: 201, body: { data: inReview({ notes: [note()] }) } }] });
    await userEvent.click(actions()!);
    await userEvent.click(screen.getByRole("menuitem", { name: IepNoteText.ADD }));
    expect(button(IepNoteText.SAVE)).toBeDisabled();
    await userEvent.type(screen.getByRole("textbox", { name: new RegExp(IepNoteText.LABEL) }), "Say why he needs an IEP");
    await userEvent.click(button(IepNoteText.SAVE)!);

    expect(await screen.findByText("Say why he needs an IEP")).toBeInTheDocument();
    const post = (fetch.mock.calls as unknown as [unknown, RequestInit?][]).find(([, init]) => init?.method === "POST")!;
    expect(JSON.parse(String(post[1]!.body))).toEqual({ section: "IDENTITY", text: "Say why he needs an IEP" });
    expect(button(IepProgramText.APPROVE)).toBeDisabled();
    expect(screen.getByText("1 Open Note")).toBeInTheDocument();
  });

  it("resolves a note, and takes back their own after asking", async () => {
    vi.spyOn(confirm, "ask").mockResolvedValue(true);
    await open(inReview({ notes: [note(), note({ id: "a1b20000-0000-4000-8000-000000000002", text: "By another", author: "other@millennia21.id" })] }), MANAGER, {
      [iepProgramNotePath(NOTE_ID)]: [ok(inReview())],
    });
    expect(screen.getAllByRole("button", { name: IepNoteText.RESOLVE })).toHaveLength(2);
    expect(screen.getAllByRole("button", { name: IepNoteText.WITHDRAW })).toHaveLength(1);
    await userEvent.click(button(IepNoteText.WITHDRAW)!);
    await vi.waitFor(() => expect(screen.queryByText("Say why he needs an IEP")).toBeNull());
    expect(button(IepProgramText.APPROVE)).toBeEnabled();
  });
});

describe("a Plan IEP sent back to the SE teacher", () => {
  it("shows the note under its section with Done off, and Done on once it is resolved", async () => {
    await open(draft({ notes: [note()] }), WRITER, { [iepProgramNoteResolvePath(NOTE_ID)]: [ok(draft({ notes: [note({ resolved_at: "2026-12-21T03:00:00.000Z" })] }))] });
    expect(screen.queryByRole("region", { name: IepProgramText.REVIEW })).toBeNull();
    expect(screen.getByText("Say why he needs an IEP")).toBeInTheDocument();
    expect(button(IepProgramText.DONE)).toBeDisabled();
    expect(button(IepNoteText.WITHDRAW)).toBeNull();
    await userEvent.click(actions()!);
    expect(screen.queryByRole("menuitem", { name: IepNoteText.ADD })).toBeNull();
    await userEvent.click(button(IepNoteText.RESOLVE)!);
    await vi.waitFor(() => expect(button(IepProgramText.DONE)).toBeEnabled());
    expect(screen.getByText(IepNoteText.RESOLVED)).toBeInTheDocument();
  });

  it("keeps the note in sight while the section is edited, with its actions off", async () => {
    await open(draft({ notes: [note()] }), WRITER);
    await userEvent.click(actions()!);
    await userEvent.click(screen.getByRole("menuitem", { name: IepProgramText.EDIT }));
    expect(screen.getByText("Say why he needs an IEP")).toBeInTheDocument();
    expect(button(IepNoteText.RESOLVE)).toBeDisabled();
  });

  it("takes a note up to the same length as the server", () => {
    expect(LIMITS.IEP_NOTE_MAX).toBe(500);
  });
});
