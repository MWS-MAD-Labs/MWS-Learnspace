import { render, screen, waitFor } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { iepWeekPhotoRemovePath, iepWeekPhotoStudentsPath, iepWeekPhotosPath } from "#lib/constants/api.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import { fullStudents, openStudents, photoCounts, withoutPhoto } from "#lib/utils/iep-week-photos.ts";
import { mockApi, ok } from "./academic-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
const { default: Photos } = await import("#lib/components/iep/IepWeekPhotos.svelte");

const A = "7f000000-0000-4000-8000-0000000000a1";
const B = "7f000000-0000-4000-8000-0000000000a2";
const KEY = "a".repeat(64);
const week = "2026-12-07";
const students = [
  { id: A, full_name: "Alya Putri", locked: false },
  { id: B, full_name: "Bima Aditya", locked: false },
];
const photo = (ids: string[], key = KEY) => ({ key, name: "work.webp", content_type: "image/webp", size_bytes: 2048, created_at: "2026-12-08T02:00:00.000Z", uploaded_by: "sari@millennia21.id", students: ids.map((id, i) => ({ student_id: id, attachment_id: `7f000000-0000-4000-8000-0000000000c${i}` })) });
const listing = (photos: ReturnType<typeof photo>[]) => ok({ week_starting: week, photos });

afterEach(() => {
  toast.clear();
  vi.unstubAllGlobals();
});

describe("the photos of the week by student", () => {
  it("counts the photos of each student and names those without one", () => {
    const photos = [photo([A])];
    expect(photoCounts(photos).get(A)).toBe(1);
    expect(withoutPhoto(students, photos).map((s) => s.id)).toEqual([B]);
    expect(openStudents([...students, { id: "x", full_name: "X", locked: true }])).toHaveLength(2);
    expect(fullStudents(students, Array.from({ length: 6 }, (_, i) => photo([A], String(i).repeat(64))))).toEqual([students[0]]);
  });
});

describe("the documentation of the week", () => {
  it("takes the photo from a student picked out and tells the page", async () => {
    const fetchMock = mockApi({
      [iepWeekPhotosPath(week)]: [listing([photo([A, B])])],
      [iepWeekPhotoStudentsPath()]: [ok({ week_starting: week, photos: [photo([A])] })],
    });
    const onchange = vi.fn();
    render(Photos, { week, students, onchange });
    await userEvent.click(await screen.findByRole("button", { name: /Students: work.webp/ }));
    await userEvent.click(await screen.findByRole("option", { name: /Bima Aditya/ }));

    await waitFor(() => expect((fetchMock.mock.calls as unknown as [string, RequestInit][]).some(([, init]) => init?.method === "PUT")).toBe(true));
    const put = (fetchMock.mock.calls as unknown as [string, RequestInit][]).find(([, init]) => init?.method === "PUT")!;
    expect(JSON.parse(String(put[1].body))).toEqual({ week_starting: week, key: KEY, student_ids: [A] });
    expect(onchange).toHaveBeenCalled();
  });

  it("removes a photo for every student after asking", async () => {
    const fetchMock = mockApi({
      [iepWeekPhotosPath(week)]: [listing([photo([A, B])])],
      [iepWeekPhotoRemovePath(week, KEY)]: [ok({ week_starting: week, photos: [] })],
    });
    render(Photos, { week, students });
    await userEvent.click(await screen.findByRole("button", { name: "Remove Photo: work.webp" }));
    confirm.answer(true);

    await waitFor(() => expect(screen.queryByRole("button", { name: "Remove Photo: work.webp" })).not.toBeInTheDocument());
    expect((fetchMock.mock.calls as unknown as [string, RequestInit][]).some(([, init]) => init?.method === "DELETE")).toBe(true);
  });

  const png = () => new File([new Uint8Array(2048)], "photo.png", { type: "image/png" });

  it("keeps a new photo waiting under its preview until the students are picked, then adds it", async () => {
    const fetchMock = mockApi({
      [iepWeekPhotosPath(week)]: [listing([])],
      [iepWeekPhotosPath()]: [{ status: 201, body: { data: { week_starting: week, photos: [photo([A, B])] } } }],
    });
    render(Photos, { week, students });
    await userEvent.upload(await screen.findByLabelText("Choose Photo"), png());

    const add = await screen.findByRole("button", { name: "Add Photo" });
    expect(add).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: /Students/ }));
    await userEvent.click(await screen.findByRole("option", { name: /Alya Putri/ }));
    await userEvent.click(await screen.findByRole("option", { name: /Bima Aditya/ }));
    expect(add).toBeEnabled();
    await userEvent.click(add);

    await waitFor(() => expect(screen.queryByRole("button", { name: "Add Photo" })).not.toBeInTheDocument());
    const post = (fetchMock.mock.calls as unknown as [string, RequestInit][]).find(([, init]) => init?.method === "POST")!;
    expect((post[1].body as FormData).getAll("student_ids")).toEqual([A, B]);
  });

  it("picks the only student by itself", async () => {
    mockApi({ [iepWeekPhotosPath(week)]: [listing([])] });
    render(Photos, { week, students: [students[0]!] });
    await userEvent.upload(await screen.findByLabelText("Choose Photo"), png());

    expect(await screen.findByRole("button", { name: "Add Photo" })).toBeEnabled();
  });

  it("has no list of students above the box to choose a photo", async () => {
    mockApi({ [iepWeekPhotosPath(week)]: [listing([])] });
    render(Photos, { week, students });

    await screen.findByLabelText("Choose Photo");
    expect(screen.queryByText("Add For")).not.toBeInTheDocument();
  });

  it("only shows the photos, with the names of their students, once every student was sent", async () => {
    mockApi({ [iepWeekPhotosPath(week)]: [listing([photo([A, B])])] });
    render(Photos, { week, students: students.map((student) => ({ ...student, locked: true })) });

    // Several students are a count that opens the list, not names run together.
    const count = await screen.findByRole("button", { name: /2 Students/ });
    await userEvent.click(count);
    expect(await screen.findByText("Alya Putri")).toBeInTheDocument();
    expect(screen.getByText("Bima Aditya")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Remove Photo/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Students: work.webp/ })).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Choose Photo")).not.toBeInTheDocument();
  });
});
