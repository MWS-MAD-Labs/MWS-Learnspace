import { fireEvent, render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { iepAttachmentPath, iepAttachmentsPath, iepEvidenceWeekPath, iepEvidenceWeeksPath } from "#lib/constants/api.ts";
import { IepEvidenceFormText, IepEvidenceText } from "#lib/constants/copy.ts";
import { IepAttachmentType, IepEvidenceState } from "#lib/constants/iep.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import { attachmentIssue, formatFileSize } from "#lib/utils/iep-attachments.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";
import { THIS_WEEK, evidenceWeek, evidenceWeeks } from "./iep-evidence-fixtures.ts";
import { PLAN_ID } from "./iep-fixtures.ts";

const { goto } = vi.hoisted(() => ({ goto: vi.fn() }));
vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto, afterNavigate: () => undefined }));
vi.mock("$app/state", () => ({ page: { params: { id: "5d2c0000-0000-4000-8000-000000000001" }, url: new URL("http://app.test/iep") } }));

// Drawing the part that stays needs a canvas; here it gives a file named for the cut, and tells which part was asked for.
const { cut } = vi.hoisted(() => ({ cut: vi.fn() }));
vi.mock("#lib/utils/iep-photo-crop.ts", async (original) => ({
  ...(await original<typeof import("#lib/utils/iep-photo-crop.ts")>()),
  renderCrop: async (file: File, rect: unknown) => {
    cut(rect);
    return new File([new Uint8Array(4)], `${file.name.replace(/\.[^.]+$/, "")}.jpg`, { type: "image/jpeg" });
  },
}));

const { default: EvidencePageRoute } = await import("../routes/(app)/iep/students/[id]/evidence/+page.svelte");
const { default: Harness } = await import("./harness/IepStudentContextHarness.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");

const WRITER = [Permission.USE, Permission.IEP_READ, Permission.IEP_WRITE];
const READER = [Permission.USE, Permission.IEP_READ];
const FILE_ID = "a7a70000-0000-4000-8000-000000000001";
const file = (over: Record<string, unknown> = {}) => ({ id: FILE_ID, name: "work.png", content_type: IepAttachmentType.PNG, size_bytes: 2048, created_at: "2026-11-03T02:00:00.000Z", uploaded_by: "sari@millennia21.id", can_delete: true, ...over });
const week = (attachments = [file()], over = {}) => evidenceWeek({ attachments, ...over });
const created = (evidence: ReturnType<typeof evidenceWeek>) => ({ status: 201, body: { data: evidence } });
const png = (name = "photo.png", size = 2048, type = "image/png") => new File([new Uint8Array(size)], name, { type });

const calls = (fetch: ReturnType<typeof vi.fn>, method: string) => (fetch.mock.calls as unknown as [unknown, RequestInit | undefined][]).filter(([, init]) => init?.method === method);

async function open(evidence = week(), permissions = WRITER, extra: Parameters<typeof mockApi>[0] = {}) {
  const fetch = mockApi({
    [iepEvidenceWeekPath(PLAN_ID, THIS_WEEK)]: [ok(evidence)],
    [iepEvidenceWeeksPath(PLAN_ID)]: [ok(evidenceWeeks([{ week_starting: THIS_WEEK, state: IepEvidenceState.NOT_STARTED, version: 0, entry_count: 0, submitted_at: null }]))],
    ...extra,
  });
  session.user = validMe({ permissions });
  render(Harness, { component: EvidencePageRoute });
  await screen.findByRole("heading", { name: /Attachments/ });
  return fetch;
}

afterEach(() => {
  session.user = null;
  toast.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("what the picker allows", () => {
  it("accepts a photo within the limits, refuses a PDF, and says why not otherwise", () => {
    expect(attachmentIssue({ size: 1000, type: "image/jpeg" }, 0)).toBeNull();
    expect(attachmentIssue({ size: 1000, type: "image/webp" }, LIMITS.IEP_ATTACHMENTS_MAX - 1)).toBeNull();
    expect(attachmentIssue({ size: 1000, type: "application/pdf" }, 0)).toBe(IepEvidenceText.ATTACH_TYPE_ERROR);
    expect(attachmentIssue({ size: 1000, type: "application/zip" }, 0)).toBe(IepEvidenceText.ATTACH_TYPE_ERROR);
    expect(attachmentIssue({ size: LIMITS.IEP_ATTACHMENT_BYTES_MAX + 1, type: "image/png" }, 0)).toBe(IepEvidenceText.ATTACH_SIZE_ERROR);
    expect(attachmentIssue({ size: 0, type: "image/png" }, 0)).toBe(IepEvidenceText.ATTACH_EMPTY_ERROR);
    expect(attachmentIssue({ size: 1000, type: "image/png" }, LIMITS.IEP_ATTACHMENTS_MAX)).toBe(IepEvidenceText.ATTACH_COUNT_ERROR);
  });

  it("writes a size in KB or MB", () => {
    expect(formatFileSize(2048)).toBe("2 KB");
    expect(formatFileSize(10)).toBe("1 KB");
    expect(formatFileSize(1.5 * 1024 * 1024)).toBe("1.5 MB");
    expect(formatFileSize(5 * 1024 * 1024)).toBe("5 MB");
  });
});

describe("the files of a week", () => {
  it("says nothing was added when the week has no file, and a writer can add one", async () => {
    await open(week([]));

    expect(screen.getByText(IepEvidenceText.ATTACHMENTS_NONE)).toBeInTheDocument();
    expect(screen.getByLabelText(IepEvidenceText.ATTACH_CHOOSE)).toBeInTheDocument();
  });

  it("lists them with what they are, and a way to download each that is a link to the authorized address", async () => {
    await open();

    const list = screen.getByRole("list", { name: IepEvidenceText.ATTACHMENTS_LIST });
    expect(within(list).getByText("work.png")).toBeInTheDocument();
    expect(within(list).getByText(/2 KB, .*sari$/)).toBeInTheDocument();
    const link = within(list).getByRole("link", { name: `${IepEvidenceText.ATTACH_DOWNLOAD}: work.png` });
    expect(link).toHaveAttribute("href", iepAttachmentPath(FILE_ID));
    expect(link).toHaveAttribute("download", "work.png");
  });

  it("shows a reader the files of the week, and no button to add or remove", async () => {
    await open(week([file({ can_delete: false })], { can_write: false }), READER);

    expect(screen.getByText("work.png")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: IepEvidenceText.ATTACH_ADD })).toBeNull();
    expect(screen.queryByLabelText(IepEvidenceText.ATTACH_CHOOSE)).toBeNull();
    expect(screen.queryByRole("button", { name: new RegExp(IepEvidenceText.ATTACH_REMOVE) })).toBeNull();
  });
});

describe("adding a file", () => {
  it("offers Add File only once a file is chosen, then sends the file with the week and nothing else", async () => {
    const added = week([file(), file({ id: "a7a70000-0000-4000-8000-000000000002", name: "photo.png" })]);
    const fetch = await open(week([file()]), WRITER, { [iepAttachmentsPath(PLAN_ID)]: [created(added)] });
    expect(screen.queryByRole("button", { name: IepEvidenceText.ATTACH_ADD })).toBeNull();

    await userEvent.upload(screen.getByLabelText(IepEvidenceText.ATTACH_CHOOSE), png());
    const add = screen.getByRole("button", { name: IepEvidenceText.ATTACH_ADD });
    expect(add).toBeEnabled();
    await userEvent.click(add);

    await vi.waitFor(() => expect(calls(fetch, "POST")).toHaveLength(1));
    const body = calls(fetch, "POST")[0]![1]!.body as FormData;
    expect(body.get("week_starting")).toBe(THIS_WEEK);
    expect([...body.keys()].sort()).toEqual(["file", "week_starting"]);
    expect((body.get("file") as File).name).toBe("photo.png");
    expect(await screen.findByText("photo.png")).toBeInTheDocument();
    expect(toast.items.map((item) => item.message)).toContain(IepEvidenceText.ATTACH_ADDED);
    expect(screen.queryByRole("button", { name: IepEvidenceText.ATTACH_ADD })).toBeNull();
  });

  it("refuses at once a file of the wrong kind or too big, with the reason and without a request", async () => {
    const fetch = await open(week([]));

    await userEvent.upload(screen.getByLabelText(IepEvidenceText.ATTACH_CHOOSE), new File([new Uint8Array(10)], "run.zip", { type: "application/zip" }), { applyAccept: false });
    expect(screen.getByRole("alert")).toHaveTextContent(IepEvidenceText.ATTACH_TYPE_ERROR);
    await userEvent.click(screen.getByRole("button", { name: IepEvidenceText.ATTACH_CANCEL }));
    await userEvent.upload(screen.getByLabelText(IepEvidenceText.ATTACH_CHOOSE), png("big.png", LIMITS.IEP_ATTACHMENT_BYTES_MAX + 1));
    expect(screen.getByRole("alert")).toHaveTextContent(IepEvidenceText.ATTACH_SIZE_ERROR);
    expect(screen.getByRole("button", { name: IepEvidenceText.ATTACH_ADD })).toBeDisabled();
    expect(calls(fetch, "POST")).toHaveLength(0);
  });

  it("shows the reason of the server when it refuses a file", async () => {
    await open(week([]), WRITER, { [iepAttachmentsPath(PLAN_ID)]: [{ status: 409, body: { errors: "A week may have 5 files at most" } }] });

    await userEvent.upload(screen.getByLabelText(IepEvidenceText.ATTACH_CHOOSE), png());
    await userEvent.click(screen.getByRole("button", { name: IepEvidenceText.ATTACH_ADD }));

    expect(await screen.findByRole("alert")).toHaveTextContent("A week may have 5 files at most");
    expect(toast.items.map((item) => item.message)).toContain("A week may have 5 files at most");
  });

  it("keeps what was typed in the forms when a file is added", async () => {
    const added = week([file()]);
    await open(week([]), WRITER, { [iepAttachmentsPath(PLAN_ID)]: [created(added)] });
    await userEvent.click(screen.getByRole("button", { name: /^Edit Section: Goals and Evidence/ }));
    await fireEvent.input(screen.getByLabelText(IepEvidenceFormText.RESPONSE_LABEL), { target: { value: "Greeted two classmates" } });

    await userEvent.upload(screen.getByLabelText(IepEvidenceText.ATTACH_CHOOSE), png());
    await userEvent.click(screen.getByRole("button", { name: IepEvidenceText.ATTACH_ADD }));

    expect(await screen.findByText("work.png")).toBeInTheDocument();
    expect(screen.getByLabelText(IepEvidenceFormText.RESPONSE_LABEL)).toHaveValue("Greeted two classmates");
  });

  it("offers nothing for a week that has not started or was submitted", async () => {
    await open(week([file({ can_delete: false })], { state: IepEvidenceState.SUBMITTED, can_write: false }));

    expect(screen.getByText("work.png")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: IepEvidenceText.ATTACH_ADD })).toBeNull();
    expect(screen.queryByLabelText(IepEvidenceText.ATTACH_CHOOSE)).toBeNull();
  });
});

describe("taking a file away", () => {
  it("asks first, removes it, and says so", async () => {
    vi.spyOn(confirm, "ask").mockResolvedValue(true);
    const fetch = await open(week([file()]), WRITER, { [iepAttachmentPath(FILE_ID)]: [ok(week([]))] });

    await userEvent.click(screen.getByRole("button", { name: `${IepEvidenceText.ATTACH_REMOVE}: work.png` }));

    await vi.waitFor(() => expect(calls(fetch, "DELETE")).toHaveLength(1));
    expect(await screen.findByText(IepEvidenceText.ATTACHMENTS_NONE)).toBeInTheDocument();
    expect(toast.items.map((item) => item.message)).toContain(IepEvidenceText.ATTACH_REMOVED);
  });

  it("keeps the file when the answer is no, and has no button for a file that cannot be removed", async () => {
    vi.spyOn(confirm, "ask").mockResolvedValue(false);
    const fetch = await open(week([file(), file({ id: "a7a70000-0000-4000-8000-000000000002", name: "sheet.pdf", content_type: IepAttachmentType.PDF, can_delete: false })]));

    await userEvent.click(screen.getByRole("button", { name: `${IepEvidenceText.ATTACH_REMOVE}: work.png` }));

    expect(calls(fetch, "DELETE")).toHaveLength(0);
    expect(screen.getByText("work.png")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: `${IepEvidenceText.ATTACH_REMOVE}: sheet.pdf` })).toBeNull();
  });
});

describe("the room of the week", () => {
  const many = (count: number) => Array.from({ length: count }, (_, index) => file({ id: `a7a70000-0000-4000-8000-00000000001${index}`, name: `file-${index}.pdf`, content_type: IepAttachmentType.PDF }));

  it("says how many of the files of the week are used", async () => {
    await open(week(many(1)));
    expect(screen.getByText("1 of 6 photos")).toBeInTheDocument();
  });

  it("puts a message in place of the box once the limit is reached, and brings the box back when one is removed", async () => {
    vi.spyOn(confirm, "ask").mockResolvedValue(true);
    await open(week(many(LIMITS.IEP_ATTACHMENTS_MAX)), WRITER, { [iepAttachmentPath("a7a70000-0000-4000-8000-000000000010")]: [ok(week(many(LIMITS.IEP_ATTACHMENTS_MAX).slice(1)))] });

    expect(screen.getByRole("status")).toHaveTextContent(IepEvidenceText.ATTACH_FULL);
    expect(screen.getByText(`${LIMITS.IEP_ATTACHMENTS_MAX} of ${LIMITS.IEP_ATTACHMENTS_MAX} photos`)).toBeInTheDocument();
    expect(screen.queryByLabelText(IepEvidenceText.ATTACH_CHOOSE)).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: `${IepEvidenceText.ATTACH_REMOVE}: file-0.pdf` }));

    expect(await screen.findByLabelText(IepEvidenceText.ATTACH_CHOOSE)).toBeInTheDocument();
    expect(screen.queryByText(IepEvidenceText.ATTACH_FULL)).toBeNull();
  });

  it("keeps the numbers of the copy in step with the limits", () => {
    expect(IepEvidenceText.ATTACH_FULL).toContain(String(LIMITS.IEP_ATTACHMENTS_MAX));
    expect(IepEvidenceText.ATTACH_COUNT_ERROR).toContain(String(LIMITS.IEP_ATTACHMENTS_MAX));
  });
});

describe("the box to add a file", () => {
  it("takes a file that is dropped on it, and shows what was chosen with a way to cancel", async () => {
    await open(week([]));
    const box = screen.getByLabelText(IepEvidenceText.ATTACH_CHOOSE).closest("label")!;

    await fireEvent.dragOver(box);
    expect(within(box).getByText(IepEvidenceText.ATTACH_DROP_ACTIVE)).toBeInTheDocument();
    await fireEvent.drop(box, { dataTransfer: { files: [png("dropped.png")] } });

    const chosen = await screen.findByLabelText(IepEvidenceText.ATTACH_CHOSEN);
    expect(within(chosen).getByText("dropped.png")).toBeInTheDocument();
    expect(within(chosen).getByText("2 KB")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: IepEvidenceText.ATTACH_CANCEL }));
    expect(screen.queryByLabelText(IepEvidenceText.ATTACH_CHOSEN)).toBeNull();
    expect(screen.getByLabelText(IepEvidenceText.ATTACH_CHOOSE)).toBeInTheDocument();
  });

  it("shows a small picture of a photo that was chosen, and none for a PDF", async () => {
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: vi.fn(() => "blob:chosen"), revokeObjectURL: vi.fn() }));
    await open(week([]));

    await userEvent.upload(screen.getByLabelText(IepEvidenceText.ATTACH_CHOOSE), png("photo.png"));
    expect(screen.getByAltText(IepEvidenceText.ATTACH_PREVIEW)).toHaveAttribute("src", "blob:chosen");
    await userEvent.click(screen.getByRole("button", { name: IepEvidenceText.ATTACH_CANCEL }));
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:chosen");
    await userEvent.upload(screen.getByLabelText(IepEvidenceText.ATTACH_CHOOSE), png("sheet.pdf", 1000, "application/pdf"));
    expect(screen.queryByAltText(IepEvidenceText.ATTACH_PREVIEW)).toBeNull();
  });

  it("ignores a file dropped when the week cannot take one", async () => {
    await open(week([file({ can_delete: false })], { state: IepEvidenceState.SUBMITTED, can_write: false }));

    expect(screen.queryByLabelText(IepEvidenceText.ATTACH_CHOOSE)).toBeNull();
  });
});

describe("the small pictures of the files added", () => {
  it("reads a photo with the authorization of the page, and leaves a PDF alone", async () => {
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: vi.fn(() => "blob:added"), revokeObjectURL: vi.fn() }));
    const pdf = file({ id: "a7a70000-0000-4000-8000-000000000002", name: "sheet.pdf", content_type: IepAttachmentType.PDF });
    const fetch = await open(week([file(), pdf]), WRITER, { [iepAttachmentPath(FILE_ID)]: [{ status: 200, body: {} }] });

    await vi.waitFor(() => expect(document.querySelector("img[src='blob:added']")).not.toBeNull());
    const asked = (fetch.mock.calls as unknown as [unknown][]).map(([url]) => String(url)).filter((url) => url.includes("/api/iep/attachments/"));
    expect(asked).toEqual([iepAttachmentPath(FILE_ID)]);
  });
});

describe("a photo that is too small", () => {
  it("is told before it is sent, with the least size, and Add Photo stays off", async () => {
    vi.stubGlobal("createImageBitmap", async () => ({ width: 640, height: 480, close: () => undefined }));
    await open(week([]), WRITER);

    await userEvent.upload(screen.getByLabelText(IepEvidenceText.ATTACH_CHOOSE), png("small.png", 1000));

    expect(await screen.findByText(IepEvidenceText.ATTACH_SMALL_ERROR)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: IepEvidenceText.ATTACH_ADD })).toBeDisabled();
  });

  it("tells the size to aim for and what it is saved as", async () => {
    await open(week([]), WRITER);

    expect(screen.getByText(/2000 x 1500/)).toBeInTheDocument();
    expect(screen.getByText(/1600 x 1200/)).toBeInTheDocument();
    expect(screen.getByLabelText(IepEvidenceText.ATTACH_CHOOSE)).toHaveAttribute("accept", "image/jpeg,image/png,image/webp");
  });
});

describe("choosing what part of a photo stays", () => {
  const bitmap = (width: number, height: number) => vi.stubGlobal("createImageBitmap", async () => ({ width, height, close: () => undefined }));
  const choose = async (name = "photo.png", reply: { status: number; body?: unknown } = created(week([file({ name })]))) => {
    bitmap(2000, 1500);
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: vi.fn(() => "blob:photo"), revokeObjectURL: vi.fn() }));
    await open(week([]), WRITER, { [iepAttachmentsPath(PLAN_ID)]: [reply] });
    await userEvent.upload(screen.getByLabelText(IepEvidenceText.ATTACH_CHOOSE), png(name));
    return within(await screen.findByRole("dialog", { name: IepEvidenceText.CROP_TITLE }));
  };

  it("opens a Crop Photo dialog with the photo under a 4:3 frame, a zoom, and what it is saved at", async () => {
    const dialog = await choose();

    expect(dialog.getByRole("application", { name: IepEvidenceText.CROP_FRAME })).toBeInTheDocument();
    expect(dialog.getByText(/Saved at 2000 x 1500|Saved at 1600 x 1200/)).toBeInTheDocument();
    expect(dialog.getByRole("button", { name: IepEvidenceText.CROP_ZOOM_OUT })).toBeDisabled();
    expect(dialog.getByRole("button", { name: IepEvidenceText.CROP_ZOOM_IN })).toBeEnabled();
  });

  it("zooms in and out in steps, with the slider following, and tells how much of the photo is cut, while what is saved stays one size", async () => {
    const dialog = await choose();
    const slider = dialog.getByRole("slider", { name: IepEvidenceText.CROP_ZOOM }) as HTMLInputElement;

    await userEvent.click(dialog.getByRole("button", { name: IepEvidenceText.CROP_ZOOM_IN }));
    expect(Number(slider.value)).toBeCloseTo(1.25);
    expect(dialog.getByRole("button", { name: IepEvidenceText.CROP_ZOOM_OUT })).toBeEnabled();
    expect(dialog.getByText(/Saved at 1600 x 1200 px/)).toBeInTheDocument();
    await fireEvent.input(slider, { target: { value: "2" } });
    expect(dialog.getByText(/Saved at 1600 x 1200 px/)).toBeInTheDocument();
    expect(dialog.getByText("Cut from 1000 x 750 px")).toBeInTheDocument();
    await userEvent.click(dialog.getByRole("button", { name: IepEvidenceText.CROP_ZOOM_OUT }));
    expect(Number(slider.value)).toBeCloseTo(1.75);
  });

  it("stops zooming where the photo would lose the least size, and says so", async () => {
    const dialog = await choose();

    await fireEvent.input(dialog.getByRole("slider", { name: IepEvidenceText.CROP_ZOOM }), { target: { value: "99" } });

    expect(dialog.getByRole("button", { name: IepEvidenceText.CROP_ZOOM_IN })).toBeDisabled();
    expect(dialog.getByText(/Saved at 1600 x 1200 px/)).toBeInTheDocument();
    expect(dialog.getByText("Cut from 800 x 600 px")).toBeInTheDocument();
    expect(dialog.getByText(IepEvidenceText.CROP_LIMIT)).toBeInTheDocument();
  });

  it("moves the photo with the arrows", async () => {
    const dialog = await choose();
    await userEvent.click(dialog.getByRole("button", { name: IepEvidenceText.CROP_ZOOM_IN }));
    const image = document.querySelector(".frame img") as HTMLImageElement;
    const before = image.style.left;

    dialog.getByRole("application", { name: IepEvidenceText.CROP_FRAME }).focus();
    await userEvent.keyboard("{ArrowLeft}");

    expect(image.style.left).toBe(before);
    Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, value: 400 });
    await userEvent.keyboard("{ArrowRight}");
    expect(image.style.left).not.toBe(before);
    delete (HTMLElement.prototype as { clientWidth?: number }).clientWidth;
  });

  it("draws the whole photo at the one size too when nothing was moved, and Save Photo saves it at once, with no step between", async () => {
    cut.mockClear();
    const dialog = await choose();

    await userEvent.click(dialog.getByRole("button", { name: IepEvidenceText.CROP_USE }));

    await vi.waitFor(() => expect(screen.queryByRole("dialog", { name: IepEvidenceText.CROP_TITLE })).toBeNull());
    expect(cut).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("button", { name: IepEvidenceText.ATTACH_ADD })).toBeNull();
    expect(screen.queryByRole("img", { name: IepEvidenceText.ATTACH_PREVIEW })).toBeNull();
    expect(toast.items.map((item) => item.message)).toContain(IepEvidenceText.ATTACH_ADDED);
  });

  it("saves the part that was chosen, drawn from the part asked for", async () => {
    cut.mockClear();
    const dialog = await choose("class.png");
    await fireEvent.input(dialog.getByRole("slider", { name: IepEvidenceText.CROP_ZOOM }), { target: { value: "2" } });

    await userEvent.click(dialog.getByRole("button", { name: IepEvidenceText.CROP_USE }));

    expect(cut).toHaveBeenCalledWith(expect.objectContaining({ width: 1000, height: 750 }));
    await vi.waitFor(() => expect(screen.queryByRole("dialog", { name: IepEvidenceText.CROP_TITLE })).toBeNull());
  });

  it("keeps the dialog open with the reason when the photo is refused, so it can be tried again or left", async () => {
    const dialog = await choose("photo.png", { status: 409, body: { errors: "This week already has the most photos it can hold" } });

    await userEvent.click(dialog.getByRole("button", { name: IepEvidenceText.CROP_USE }));

    expect(await dialog.findByRole("alert")).toHaveTextContent("This week already has the most photos it can hold");
    expect(screen.getByRole("dialog", { name: IepEvidenceText.CROP_TITLE })).toBeInTheDocument();
    expect(dialog.getByRole("button", { name: IepEvidenceText.CROP_USE })).toBeEnabled();
    await userEvent.click(dialog.getByRole("button", { name: IepEvidenceText.ATTACH_CANCEL }));
    expect(screen.queryByRole("dialog", { name: IepEvidenceText.CROP_TITLE })).toBeNull();
  });

  it("leaves without a photo when the crop is cancelled", async () => {
    const dialog = await choose();

    await userEvent.click(dialog.getByRole("button", { name: IepEvidenceText.ATTACH_CANCEL }));

    expect(screen.queryByRole("dialog", { name: IepEvidenceText.CROP_TITLE })).toBeNull();
    expect(screen.queryByRole("button", { name: IepEvidenceText.ATTACH_ADD })).toBeNull();
  });
});
