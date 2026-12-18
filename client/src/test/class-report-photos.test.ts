import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { classReportMainPhotoPath, classReportOverviewPath, classReportPath, classReportPhotoPath, classReportPhotosPath, classReportPublicationsPath, classReportStudentPath } from "#lib/constants/api.ts";
import { Gender } from "#lib/constants/academic.ts";
import { ClassReportStatus, ReportScale } from "#lib/constants/class-report.ts";
import { NarrativeKind } from "#lib/constants/class-narrative.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { session } from "#lib/stores/session.svelte.ts";
import { orderedPhotos, photoSlotsLabel, reportPhotoIssue } from "#lib/utils/class-report-photos.ts";
import { validMe } from "./auth-fixtures.ts";
import { CLASS_ID, mockApi, ok } from "./academic-fixtures.ts";

const pageState = vi.hoisted(() => ({ url: new URL("http://app.test/") }));

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto: vi.fn() }));
vi.mock("$app/state", () => ({
  page: {
    params: { id: "7c1e0000-0000-4000-8000-000000000001", studentId: "a0000000-0000-4000-8000-000000000001" },
    get url() {
      return pageState.url;
    },
  },
}));

const { default: StudentPage } = await import("../routes/(app)/classes/[id]/monthly-report/students/[studentId]/+page.svelte");
const { default: NarrativePhotos } = await import("#lib/components/class-narrative/NarrativeStudentPhotos.svelte");

const MONTH = "2026-11";
const ANA = "a0000000-0000-4000-8000-000000000001";
const P1 = "b1000000-0000-4000-8000-000000000001";
const P2 = "b1000000-0000-4000-8000-000000000002";
const photo = (id: string, name: string, is_main = false) => ({ id, name, is_main });
const report = { id: "d0000000-0000-4000-8000-000000000001", month: MONTH, status: ClassReportStatus.DRAFT, version: 1, subjects: [], can_send: false, can_submit: false, can_review: false, not_ready_students: 0, reviews: [], delivery: null, can_resend: false };
const student = (canWrite: boolean, photos: ReturnType<typeof photo>[] = []) => ({
  student: { id: ANA, full_name: "Ana Lestari", nick_name: "Ana", gender: Gender.FEMALE },
  month: MONTH,
  status: ClassReportStatus.DRAFT,
  focus_general: "",
  summary_level: 2,
  highlights: "",
  areas_of_growth: "",
  goals_next_month: "",
  classroom_support: "",
  parental_support: "",
  closing: "",
  version: 0,
  can_write: canWrite,
  can_add_photos: canWrite,
  photos,
  subjects: [{ subject: { id: "5a000000-0000-4000-8000-000000000001", name: "Mathematics" }, scale: ReportScale.EXPLORING, objectives: [], highlight: "", levels: {}, version: 0, can_write: false }],
});
const routes = (canWrite: boolean, photos: ReturnType<typeof photo>[] = []) => ({
  [classReportPath(CLASS_ID, MONTH)]: [ok(report)],
  [classReportOverviewPath(CLASS_ID, MONTH)]: [ok({ month: MONTH, status: "DRAFT", subjects: [], students: [] })],
  [classReportStudentPath(CLASS_ID, MONTH, ANA)]: [ok(student(canWrite, photos))],
  [classReportPublicationsPath(CLASS_ID, MONTH, ANA)]: [ok({ items: [] })],
});
const calls = (fetchMock: ReturnType<typeof mockApi>, method: string) => (fetchMock.mock.calls as unknown as [unknown, RequestInit | undefined][]).filter(([, init]) => init?.method === method);

// The photos are added in the Narrative view, under Photos: the same gallery of the student, read through the narrative.
const renderNarrative = () => render(NarrativePhotos, { state: { refreshPhotos: vi.fn() } as never, classId: CLASS_ID, kind: NarrativeKind.MONTHLY, key: MONTH, studentId: ANA });

describe("the photos of the highlights of the month in the report of a student", () => {
  beforeEach(() => {
    session.user = validMe();
    pageState.url = new URL(`http://app.test/classes/${CLASS_ID}/monthly-report/students/${ANA}?month=${MONTH}&section=report-photos`);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("shows the photos with the main one marked, and to someone who does not write them nothing to change", async () => {
    mockApi(routes(false, [photo(P1, "a.jpg", true), photo(P2, "b.jpg")]));
    render(StudentPage);

    const grid = await screen.findByRole("list", { name: "Photos of the highlights of the month" });
    const images = within(grid).getAllByRole("img");
    expect(images.map((image) => image.getAttribute("src"))).toEqual([classReportPhotoPath(CLASS_ID, MONTH, ANA, P1), classReportPhotoPath(CLASS_ID, MONTH, ANA, P2)]);
    expect(within(grid).getByText("Main")).toBeInTheDocument();
    expect(screen.queryByLabelText("Choose Photo")).toBeNull();
    expect(screen.queryByRole("button", { name: /Remove Photo/ })).toBeNull();
    expect(screen.getByText("2 of 7 photos")).toBeInTheDocument();
  });

  it("only shows them on the report page, telling the one who writes that they are added in the Narrative view", async () => {
    mockApi(routes(true, [photo(P1, "a.jpg", true)]));
    render(StudentPage);

    await screen.findByRole("list", { name: "Photos of the highlights of the month" });
    expect(screen.getByRole("note")).toHaveTextContent("Photos are added in the Narrative view, under Photos.");
    expect(screen.queryByLabelText("Choose Photo")).toBeNull();
    expect(screen.queryByRole("button", { name: /Remove Photo|Make Main/ })).toBeNull();
  });

  it("says when there are none, and gives the one who writes a place to add one", async () => {
    mockApi(routes(true));
    renderNarrative();

    expect(await screen.findByText("No photo has been added yet.")).toBeInTheDocument();
    expect(screen.getByLabelText("Choose Photo")).toBeInTheDocument();
  });

  it("adds a photo as a file the moment it is chosen, with no Save, and shows it", async () => {
    const added = student(true, [photo(P1, "highlight.jpg", true)]);
    const fetchMock = mockApi({ ...routes(true), [classReportPhotosPath(CLASS_ID, MONTH, ANA)]: [{ status: 201, body: { data: added } }] });
    renderNarrative();
    const input = await screen.findByLabelText("Choose Photo");

    await userEvent.upload(input, new File([new Uint8Array([0xff, 0xd8, 0xff, 1, 2, 3])], "highlight.jpg", { type: "image/jpeg" }));

    expect(await screen.findByRole("list", { name: "Photos of the highlights of the month" })).toBeInTheDocument();
    const [post] = calls(fetchMock, "POST");
    expect(String(post![0])).toBe(classReportPhotosPath(CLASS_ID, MONTH, ANA));
    expect((post![1]!.body as FormData).get("file")).toBeInstanceOf(File);
  });

  it("refuses at once what the server would refuse, saying why, and sends nothing", async () => {
    const fetchMock = mockApi(routes(true));
    renderNarrative();
    const input = await screen.findByLabelText("Choose Photo");

    await userEvent.upload(input, new File(["not a picture"], "notes.txt", { type: "text/plain" }), { applyAccept: false });

    expect(await screen.findByRole("alert")).toHaveTextContent("Only JPEG, PNG and WebP photos can be added.");
    expect(calls(fetchMock, "POST")).toHaveLength(0);
  });

  it("stops asking for photos at seven", async () => {
    const seven = Array.from({ length: LIMITS.REPORT_PHOTOS_MAX }, (_, index) => photo(`b1000000-0000-4000-8000-00000000010${index}`, `p${index}.jpg`, index === 0));
    mockApi(routes(true, seven));
    renderNarrative();

    expect(await screen.findByText("The student has the most photos. Remove one to add another.")).toBeInTheDocument();
    expect(screen.queryByLabelText("Choose Photo")).toBeNull();
    expect(screen.getByText("7 of 7 photos")).toBeInTheDocument();
  });

  it("makes another photo the main one, and removes one only after asking", async () => {
    const swapped = student(true, [photo(P2, "b.jpg", true), photo(P1, "a.jpg")]);
    const removed = student(true, [photo(P1, "a.jpg", true)]);
    const fetchMock = mockApi({
      ...routes(true, [photo(P1, "a.jpg", true), photo(P2, "b.jpg")]),
      [classReportMainPhotoPath(CLASS_ID, MONTH, ANA, P2)]: [ok(swapped)],
      [classReportPhotoPath(CLASS_ID, MONTH, ANA, P2)]: [ok(removed)],
    });
    renderNarrative();
    await userEvent.click(await screen.findByRole("button", { name: "Make Main: b.jpg" }));
    await vi.waitFor(() => expect(calls(fetchMock, "PUT").map(([url]) => String(url))).toEqual([classReportMainPhotoPath(CLASS_ID, MONTH, ANA, P2)]));

    const clicked = userEvent.click(await screen.findByRole("button", { name: "Remove Photo: b.jpg" }));
    await vi.waitFor(() => expect(confirm.request).not.toBeNull());
    confirm.answer(true);
    await clicked;

    await vi.waitFor(() => expect(calls(fetchMock, "DELETE").map(([url]) => String(url))).toEqual([classReportPhotoPath(CLASS_ID, MONTH, ANA, P2)]));
  });

  it("does not remove a photo when the answer is no", async () => {
    const fetchMock = mockApi(routes(true, [photo(P1, "a.jpg", true)]));
    renderNarrative();

    const clicked = userEvent.click(await screen.findByRole("button", { name: "Remove Photo: a.jpg" }));
    await vi.waitFor(() => expect(confirm.request).not.toBeNull());
    confirm.answer(false);
    await clicked;

    expect(calls(fetchMock, "DELETE")).toHaveLength(0);
  });
});

describe("the rules of the photos of a student", () => {
  const file = (size: number, type: string) => ({ size, type });

  it("says why a file cannot be added: too many, empty, too big, not a picture", () => {
    expect(reportPhotoIssue(file(1000, "image/jpeg"), 0)).toBeNull();
    expect(reportPhotoIssue(file(1000, "image/webp"), 6)).toBeNull();
    expect(reportPhotoIssue(file(1000, "image/jpeg"), 7)).toBe("A student may have 7 photos at most.");
    expect(reportPhotoIssue(file(0, "image/jpeg"), 0)).toBe("This photo is empty.");
    expect(reportPhotoIssue(file(LIMITS.IEP_ATTACHMENT_BYTES_MAX + 1, "image/png"), 0)).toBe("A photo may be 10 MB at most.");
    expect(reportPhotoIssue(file(1000, "application/pdf"), 0)).toBe("Only JPEG, PNG and WebP photos can be added.");
  });

  it("puts the main photo first and keeps the order of the rest", () => {
    expect(orderedPhotos([photo("a", "a"), photo("b", "b", true), photo("c", "c")]).map((item) => item.id)).toEqual(["b", "a", "c"]);
    expect(photoSlotsLabel(3)).toBe("3 of 7 photos");
  });
});
