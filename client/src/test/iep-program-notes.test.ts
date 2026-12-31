import { cleanup, render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { iepCatalogPath, iepProgramCommandPath, iepProgramNoteAskPath, iepProgramNoteClosePath, iepProgramNotePath, iepProgramNoteResolvePath, iepProgramNotesPath, iepProgramPath, iepStudentProgramsPath } from "#lib/constants/api.ts";
import { IepPointStatusLabel, IepPointText, IepProgramStatusLabel, IepProgramText } from "#lib/constants/copy.ts";
import { IepProgramCommand, IepProgramNoteStatus, IepProgramSection, IepProgramStatus } from "#lib/constants/iep-program.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { BadgeTone } from "#lib/constants/ui.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import { canMarkDone, canReopenSection, doneWaits, openNotes, pointActions, pointBadge, programCommands, revisionNotice, sectionChoices, semesterChoices, semesterStatus } from "#lib/utils/iep-program.ts";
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
const SECOND_ID = "a1b20000-0000-4000-8000-000000000002";
type Note = IepProgram["notes"][number];
// Sent in the first round; `fresh` is one the coordinator has not sent yet.
const note = (over: Partial<Note> = {}): Note => ({ id: NOTE_ID, section: IepProgramSection.IDENTITY, text: "Say why he needs an IEP", status: IepProgramNoteStatus.OPEN, question: null, author: ME, created_at: "2026-12-20T03:00:00.000Z", sent_at: "2026-12-20T04:00:00.000Z", round: 1, ...over });
const fresh = (over: Partial<Note> = {}) => note({ sent_at: null, round: null, ...over });
const unclear = (over: Partial<Note> = {}) => note({ status: IepProgramNoteStatus.UNCLEAR, question: "From which test?", ...over });
const inReview = (over: Partial<IepProgram> = {}) => iepProgram({ status: IepProgramStatus.IN_REVIEW, content: completeContent(), done_sections: REQUIRED, can_write: false, can_manage: true, submitted_at: "2026-12-18T03:00:00.000Z", ...over });
const revised = (over: Partial<IepProgram> = {}) => iepProgram({ content: completeContent(), revision_requested: true, done_sections: REQUIRED.filter((key) => key !== IepProgramSection.IDENTITY), notes: [note()], ...over });
const draft = (over: Partial<IepProgram> = {}) => iepProgram({ content: completeContent(), ...over });

const open = async (program: IepProgram, permissions: string[], more: Record<string, unknown[]> = {}) => {
  session.user = validMe({ permissions, email: ME });
  const fetch = mockApi({ [iepStudentProgramsPath(IEP_STUDENT_ID)]: [ok(programList())], [iepCatalogPath()]: [ok({ items: CATALOG })], [iepProgramPath(PROGRAM_ID)]: [ok(program)], ...more } as never);
  render(ProgramPage);
  await screen.findByRole("heading", { name: IepProgramText.TITLE });
  return fetch;
};
const button = (name: string) => screen.queryByRole("button", { name });

afterEach(() => {
  session.user = null;
  toast.clear();
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const requests = (fetch: Awaited<ReturnType<typeof open>>, method: string) => (fetch.mock.calls as unknown as [unknown, RequestInit?][]).filter(([, init]) => init?.method === method).map(([url, init]) => [String(url), JSON.parse(String(init!.body ?? "null"))]);

describe("the points to revise, by who looks at them", () => {
  const none = { edit: false, remove: false, address: false, ask: false, reply: false };
  it.each<[string, IepProgram, Note, Partial<typeof none>]>([
    ["the coordinator, on their own point not sent yet", inReview(), fresh(), { edit: true, remove: true }],
    ["the coordinator, on the point of another", inReview(), fresh({ author: "other@millennia21.id" }), { remove: true }],
    ["the coordinator, on an unclear point", inReview(), unclear(), { reply: true }],
    ["the coordinator, on an addressed point", inReview(), note({ status: IepProgramNoteStatus.RESOLVED }), {}],
    ["the coordinator, while the SE teacher revises", revised({ can_write: false, can_manage: true }), note(), {}],
    ["the SE teacher, on an open point", revised(), note(), { address: true, ask: true }],
    ["the SE teacher, on what they asked about", revised(), unclear(), { address: true }],
    ["the SE teacher, on an answered point", revised(), note({ status: IepProgramNoteStatus.RESOLVED }), {}],
    ["the SE teacher, while it is reviewed", inReview({ can_manage: false }), unclear(), {}],
    ["a reader", revised({ can_write: false }), note(), {}],
  ])("%s", (_who, program, point, may) => {
    expect(pointActions(program, point, ME)).toEqual({ ...none, ...may });
  });

  it("offers either Approve or Request Revision, and neither while an unclear point waits", () => {
    const waits = (program: IepProgram) => Object.fromEntries(programCommands(program).map((offer) => [offer.command, offer.waits]));
    expect(waits(inReview())).toEqual({ [IepProgramCommand.APPROVE]: undefined, [IepProgramCommand.REQUEST_REVISION]: IepProgramText.REQUEST_WAITS });
    expect(waits(inReview({ notes: [fresh()] }))).toEqual({ [IepProgramCommand.APPROVE]: IepProgramText.APPROVE_WAITS, [IepProgramCommand.REQUEST_REVISION]: undefined });
    expect(waits(inReview({ notes: [unclear(), fresh({ id: SECOND_ID })] }))).toEqual({ [IepProgramCommand.APPROVE]: IepProgramText.UNCLEAR_WAITS, [IepProgramCommand.REQUEST_REVISION]: IepProgramText.UNCLEAR_WAITS });
    expect(waits(inReview({ notes: [note({ status: IepProgramNoteStatus.RESOLVED })] }))[IepProgramCommand.APPROVE]).toBeUndefined();
  });

  it("holds back Done on a section until its points are answered; asking is an answer", () => {
    expect(doneWaits(revised(), IepProgramSection.IDENTITY)).toBe(IepProgramText.DONE_WAITS);
    expect(canMarkDone(revised({ notes: [unclear()] }), IepProgramSection.IDENTITY)).toBe(true);
    const two = revised({ done_sections: REQUIRED.filter((key) => key !== IepProgramSection.HOME), notes: [note()] });
    expect(doneWaits(two, IepProgramSection.HOME)).toBe(IepProgramText.SEND_WAITS);
  });

  it("opens again only the sections of the last round", () => {
    const program = revised({ done_sections: REQUIRED, notes: [note({ status: IepProgramNoteStatus.RESOLVED, section: IepProgramSection.HOME }), note({ id: SECOND_ID, status: IepProgramNoteStatus.RESOLVED, round: 2 })] });
    expect(REQUIRED.filter((key) => canReopenSection(program, key))).toEqual([IepProgramSection.IDENTITY]);
    expect(canReopenSection(draft({ done_sections: REQUIRED }), IepProgramSection.HOME)).toBe(true);
  });

  it("marks a section with a point that waits before one that is Done", () => {
    const tones = sectionChoices(inReview({ notes: [fresh()] }), IepProgramSection.IDENTITY).map((choice) => choice.mark?.tone);
    expect([tones[0], tones[2], tones[8]]).toEqual([BadgeTone.DANGER, BadgeTone.SUCCESS, undefined]);
    expect(openNotes(revised({ notes: [note({ status: IepProgramNoteStatus.CLOSED })] }))).toEqual([]);
  });

  it("tells the SE teacher alone what to revise and what is left", () => {
    expect(revisionNotice(revised())).toBe(`1 point to revise in Student Identity. ${IepPointText.RESEND}`);
    expect(revisionNotice(revised({ notes: [unclear()] }))).toBe(IepPointText.ALL_ANSWERED);
    expect(revisionNotice(revised({ can_write: false }))).toBeNull();
    expect(revisionNotice(draft())).toBeNull();
  });

  it("names the state of a point and of an IEP that came back", () => {
    expect(pointBadge(fresh()).label).toBe(IepPointStatusLabel.NOT_SENT);
    expect(pointBadge(unclear()).label).toBe(IepPointStatusLabel.UNCLEAR);
    const [choice] = semesterChoices(programList({ items: [{ ...programList().items[0]!, revision_requested: true }] }));
    expect(semesterStatus(choice!).label).toBe(IepProgramStatusLabel.REVISION_REQUESTED);
  });
});

describe("a Plan IEP with the coordinator", () => {
  it("adds a revision to the section shown, with Save off until it has words, and then holds back Approve", async () => {
    const fetch = await open(inReview(), MANAGER, { [iepProgramNotesPath(PROGRAM_ID)]: [{ status: 201, body: { data: inReview({ notes: [fresh()] }) } }] });
    expect(button(IepProgramText.REQUEST_REVISION)).toBeDisabled();
    expect(screen.getByText(`${IepProgramText.SENT_ON} 18 Dec`)).toBeInTheDocument();
    await userEvent.click(button(IepPointText.ADD)!);
    expect(button(IepPointText.SAVE)).toBeDisabled();
    await userEvent.type(screen.getByRole("textbox", { name: new RegExp(IepPointText.ADD_LABEL) }), "Say why he needs an IEP");
    await userEvent.click(button(IepPointText.SAVE)!);

    expect(await screen.findByText(IepPointStatusLabel.NOT_SENT)).toBeInTheDocument();
    expect(requests(fetch, "POST")[0]![1]).toEqual({ section: "IDENTITY", text: "Say why he needs an IEP" });
    expect(button(IepProgramText.APPROVE)).toBeDisabled();
    expect(button(IepProgramText.REQUEST_REVISION)).toBeEnabled();
  });

  it("does not offer a revision on the team and the consent", async () => {
    await open(inReview(), MANAGER);
    expect(button(IepPointText.ADD)).not.toBeNull();
    await userEvent.click(button(IepProgramText.NEXT)!);
    expect(screen.getByRole("region", { name: /IEP Team/ })).toBeInTheDocument();
    expect(button(IepPointText.ADD)).toBeNull();
  });

  it("shows every point under its section before the request is sent", async () => {
    const notes = [fresh(), fresh({ id: SECOND_ID, section: IepProgramSection.HOME, text: "Say how often" })];
    const fetch = await open(inReview({ notes }), MANAGER, { [iepProgramCommandPath(PROGRAM_ID)]: [ok(revised({ can_write: false, can_manage: true }))] });
    await userEvent.click(button(IepProgramText.REQUEST_REVISION)!);
    const dialog = within(await screen.findByRole("dialog"));
    expect(within(dialog.getByRole("region", { name: /Student Identity/ })).getByText("Say why he needs an IEP")).toBeInTheDocument();
    expect(within(dialog.getByRole("region", { name: /Partnership/ })).getByText("Say how often")).toBeInTheDocument();
    await userEvent.click(dialog.getByRole("button", { name: IepProgramText.REQUEST_REVISION }));

    expect(await screen.findByText(IepProgramStatusLabel.REVISION_REQUESTED)).toBeInTheDocument();
    expect(requests(fetch, "POST")[0]![1]).toEqual({ expected_version: 1, command: IepProgramCommand.REQUEST_REVISION });
  });

  it("changes a point that is not sent, with Save off until the words differ, and removes it after asking", async () => {
    vi.spyOn(confirm, "ask").mockResolvedValue(true);
    const fetch = await open(inReview({ notes: [fresh()] }), MANAGER, { [iepProgramNotePath(NOTE_ID)]: [ok(inReview({ notes: [fresh({ text: "Say why" })] })), ok(inReview())] });
    const point = () => within(screen.getByRole("region", { name: IepPointText.TITLE }));
    await userEvent.click(point().getByRole("button", { name: IepPointText.EDIT }));
    expect(button(IepPointText.SAVE)).toBeDisabled();
    const box = screen.getByRole("textbox", { name: new RegExp(IepPointText.ADD_LABEL) });
    await userEvent.clear(box);
    await userEvent.type(box, "Say why");
    await userEvent.click(button(IepPointText.SAVE)!);
    expect(await point().findByText("Say why")).toBeInTheDocument();
    expect(requests(fetch, "PUT")[0]![1]).toEqual({ text: "Say why" });

    await userEvent.click(point().getByRole("button", { name: IepPointText.REMOVE }));
    await vi.waitFor(() => expect(screen.queryByText("Say why")).toBeNull());
    expect(button(IepProgramText.APPROVE)).toBeEnabled();
  });

  it("replies to an unclear point, or closes it after asking", async () => {
    vi.spyOn(confirm, "ask").mockResolvedValue(true);
    const fetch = await open(inReview({ notes: [unclear(), unclear({ id: SECOND_ID, text: "Second" })] }), MANAGER, {
      [iepProgramNoteClosePath(NOTE_ID)]: [ok(inReview({ notes: [unclear({ status: IepProgramNoteStatus.CLOSED }), unclear({ id: SECOND_ID, text: "Second" })] }))],
      [iepProgramNotesPath(PROGRAM_ID)]: [{ status: 201, body: { data: inReview({ notes: [unclear({ id: SECOND_ID, status: IepProgramNoteStatus.REPLIED }), fresh({ text: "The one of May" })] }) } }],
    });
    await userEvent.click(screen.getAllByRole("button", { name: IepPointText.CLOSE })[0]!);
    expect(await screen.findByText(IepPointStatusLabel.CLOSED)).toBeInTheDocument();
    await userEvent.click(button(IepPointText.REPLY)!);
    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.getByText("From which test?")).toBeInTheDocument();
    await userEvent.type(dialog.getByRole("textbox"), "The one of May");
    await userEvent.click(dialog.getByRole("button", { name: IepPointText.SAVE }));
    expect(await screen.findByText(IepPointStatusLabel.REPLIED)).toBeInTheDocument();
    expect(requests(fetch, "POST")[0]![1]).toEqual({ section: "IDENTITY", text: "The one of May", reply_to: SECOND_ID });
  });
});

describe("a Plan IEP back with the SE teacher", () => {
  it("opens on the first section to revise and says what to do", async () => {
    await open(revised({ done_sections: REQUIRED.filter((key) => key !== IepProgramSection.HOME), notes: [note({ section: IepProgramSection.HOME })] }), WRITER);
    expect(screen.getByRole("region", { name: /Partnership and Support at Home/ })).toBeInTheDocument();
    expect(screen.getByText(/1 point to revise in Partnership/)).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: IepProgramText.REVIEW })).toBeNull();
    expect(button(IepPointText.ADD)).toBeNull();
  });

  it("turns Done on once the point is addressed", async () => {
    await open(revised(), WRITER, { [iepProgramNoteResolvePath(NOTE_ID)]: [ok(revised({ notes: [note({ status: IepProgramNoteStatus.RESOLVED })] }))] });
    expect(button(IepProgramText.DONE)).toBeDisabled();
    await userEvent.click(button(IepPointText.ADDRESS)!);
    await vi.waitFor(() => expect(button(IepProgramText.DONE)).toBeEnabled());
    expect(screen.getByText(IepPointStatusLabel.RESOLVED)).toBeInTheDocument();
  });

  it("asks what a point means, with the point in sight", async () => {
    const fetch = await open(revised(), WRITER, { [iepProgramNoteAskPath(NOTE_ID)]: [ok(revised({ notes: [unclear()] }))] });
    await userEvent.click(button(IepPointText.ASK)!);
    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.getByText("Say why he needs an IEP")).toBeInTheDocument();
    await userEvent.type(dialog.getByRole("textbox"), "From which test?");
    await userEvent.click(dialog.getByRole("button", { name: IepPointText.SEND_QUESTION }));
    expect(await screen.findByText(IepPointStatusLabel.UNCLEAR)).toBeInTheDocument();
    expect(requests(fetch, "PUT")[0]![1]).toEqual({ text: "From which test?" });
    expect(button(IepProgramText.DONE)).toBeEnabled();
  });

  it("keeps the point in sight while the section is edited, with its answers off", async () => {
    await open(revised(), WRITER);
    await userEvent.click(button(IepProgramText.EDIT)!);
    expect(screen.getByText("Say why he needs an IEP")).toBeInTheDocument();
    expect(button(IepPointText.ADDRESS)).toBeDisabled();
  });

  it("takes a point up to the same length as the server", () => {
    expect(LIMITS.IEP_NOTE_MAX).toBe(500);
  });
});
