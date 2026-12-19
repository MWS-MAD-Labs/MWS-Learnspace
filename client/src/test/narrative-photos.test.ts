import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import NarrativePhotosSheet from "#lib/components/class-narrative/NarrativePhotosSheet.svelte";
import { NarrativeKind, PHOTOS_KEY } from "#lib/constants/class-narrative.ts";
import { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
import { sectionsOf } from "#lib/utils/class-narrative-sections.ts";
import { photosComplete, photoStudentNeighbours, photoStudentOptions, galleryProgress, galleryStudentOptions, galleryStudentsOf, photoStudentsOf, pickPhotoStudent } from "#lib/utils/narrative-photos.ts";
import type { ClassNarrative } from "#lib/validation/class-narrative.ts";
import type { ReportOverview } from "#lib/validation/class-report.ts";
import type { MidOverview } from "#lib/validation/mid-report.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto: vi.fn(), afterNavigate: () => undefined }));

const monthly = { students: [{ id: "a", full_name: "Ana", photos: 2 }, { id: "b", full_name: "Budi", photos: 0 }] } as unknown as ReportOverview;
const mid = {
  students: [
    { id: "a", full_name: "Ana", photos: { formal: true, signature: true, gallery: { e1: 1, dance: 3 } } },
    { id: "b", full_name: "Budi", photos: { formal: true, signature: false, gallery: { dance: 1 } } },
  ],
} as unknown as MidOverview;

describe("the Photos section of the narrative", () => {
  it("counts the photos the Photos section needs: a highlight for a month; the formal and the signature for a semester, its galleries being in their cards", () => {
    expect(photoStudentsOf(monthly)).toEqual([{ id: "a", name: "Ana", have: 1, need: 1 }, { id: "b", name: "Budi", have: 0, need: 1 }]);
    expect(photoStudentsOf(mid)).toEqual([{ id: "a", name: "Ana", have: 2, need: 2 }, { id: "b", name: "Budi", have: 1, need: 2 }]);
    // An event needs one photo of each student, an activity none: it is listed by how many there are.
    const event = galleryStudentsOf(mid, "e1", 1);
    expect(event.map((row) => row.have)).toEqual([1, 0]);
    expect(galleryStudentOptions(event).map((row) => row.label)).toEqual(["Ana · 1/1", "Budi · 0/1"]);
    expect(galleryProgress(event)).toBe("1 of 2 have a photo");
    const dance = galleryStudentsOf(mid, "dance", 0);
    expect(galleryStudentOptions(dance).map((row) => row.label)).toEqual(["Ana · 3 photos", "Budi · 1 photo"]);
    expect(galleryProgress(dance)).toBeNull();
    expect(photoStudentsOf(null)).toEqual([]);
  });

  it("opens the student asked for, else the first one still missing a photo, and steps between them", () => {
    const rows = photoStudentsOf(monthly);
    expect(pickPhotoStudent(rows, null)).toBe("b");
    expect(pickPhotoStudent(rows, "a")).toBe("a");
    expect(pickPhotoStudent(rows, "x")).toBe("b");
    expect(photoStudentNeighbours(rows, "a")).toEqual({ previous: null, next: "b" });
    expect(photoStudentOptions(rows)).toEqual([{ value: "a", label: "Ana · 1/1" }, { value: "b", label: "Budi · 0/1" }]);
    expect(photosComplete(rows)).toBe(false);
    expect(photosComplete([])).toBe(false);
  });

  it("is listed after the subjects, the homeroom teacher's, done once every student has every photo", () => {
    const narrative = { summary: null, status: null, version: 0, scale: [], subjects: [], events: [], can_add_event: true, can_decide: false, review: { phases: [], phase: null } } as unknown as ClassNarrative;
    expect(sectionsOf(narrative).some((row) => row.key === PHOTOS_KEY)).toBe(false);
    expect(sectionsOf(narrative, undefined, undefined, undefined, { done: true, started: true }).find((row) => row.key === PHOTOS_KEY)).toMatchObject({ label: "Highlight Of The Month", own: true, done: true });
    expect(sectionsOf({ ...narrative, can_add_event: false }, undefined, undefined, undefined, { done: false, started: false }).find((row) => row.key === PHOTOS_KEY)).toMatchObject({ own: false, done: false });
  });

  it("shows one student at a time with how many students have every photo, and moves to another", async () => {
    const state = new ClassNarrativeState("class", "2026-12");
    state.narrative = { status: "DRAFT" } as unknown as ClassNarrative;
    const onstudent = vi.fn();
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>(() => {})));
    render(NarrativePhotosSheet, { state, classId: "class", kind: NarrativeKind.MONTHLY, key: "2026-12", students: photoStudentsOf(monthly), studentId: "b", onstudent });

    expect(screen.getByRole("heading", { name: /Highlight Of The Month/ })).toBeInTheDocument();
    expect(screen.getByText("1 of 2 students have every photo")).toBeInTheDocument();
    expect(screen.queryByText(/locked with the approved narrative/)).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Previous Student" }));
    expect(onstudent).toHaveBeenCalledWith("a");
    expect(screen.getByRole("button", { name: "Next Student" })).toBeDisabled();
    vi.unstubAllGlobals();
  });

  it("says the photos are locked once the narrative is approved", () => {
    const state = new ClassNarrativeState("class", "2026-12");
    state.narrative = { status: "APPROVED" } as unknown as ClassNarrative;
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>(() => {})));
    render(NarrativePhotosSheet, { state, classId: "class", kind: NarrativeKind.MONTHLY, key: "2026-12", students: photoStudentsOf(monthly), studentId: "a", onstudent: () => undefined });

    expect(screen.getByText("The photos are locked with the approved narrative. Use Back to Draft to change them.")).toBeInTheDocument();
    vi.unstubAllGlobals();
  });
});
