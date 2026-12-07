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
  it("names the students that still need a photo", async () => {
    mockApi({ [iepWeekPhotosPath(week)]: [listing([photo([A])])] });
    render(Photos, { week, students });

    expect(await screen.findByText("Needs a photo")).toBeInTheDocument();
    expect(screen.getByText("Bima Aditya")).toBeInTheDocument();
  });

  it("says so when there is no photo yet", async () => {
    mockApi({ [iepWeekPhotosPath(week)]: [listing([])] });
    render(Photos, { week, students });

    expect(await screen.findByText(/Every student needs at least one photo/)).toBeInTheDocument();
  });

  it("takes the photo from a student picked out and tells the page", async () => {
    const fetchMock = mockApi({
      [iepWeekPhotosPath(week)]: [listing([photo([A, B])])],
      [iepWeekPhotoStudentsPath()]: [ok({ week_starting: week, photos: [photo([A])] })],
    });
    const onchange = vi.fn();
    render(Photos, { week, students, onchange });
    await userEvent.click(await screen.findByRole("button", { name: /Students: work.webp/ }));
    await userEvent.click(await screen.findByRole("option", { name: /Bima Aditya/ }));

    await waitFor(() => expect(screen.getByText("Needs a photo")).toBeInTheDocument());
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

    await waitFor(() => expect(screen.getByText(/Every student needs at least one photo/)).toBeInTheDocument());
    expect((fetchMock.mock.calls as unknown as [string, RequestInit][]).some(([, init]) => init?.method === "DELETE")).toBe(true);
  });
});
