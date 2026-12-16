import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import NarrativePhotosSheet from "#lib/components/class-narrative/NarrativePhotosSheet.svelte";
import { NarrativeKind, PHOTOS_KEY } from "#lib/constants/class-narrative.ts";
import { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
import { sectionsOf } from "#lib/utils/class-narrative-sections.ts";
import { photosComplete, photoStudentNeighbours, photoStudentOptions, photoStudentsOf, pickPhotoStudent } from "#lib/utils/narrative-photos.ts";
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
  it("counts the photos each student needs: a highlight for a month; the formal, the signature and one in every event for a semester", () => {
    expect(photoStudentsOf(monthly)).toEqual([{ id: "a", name: "Ana", have: 1, need: 1 }, { id: "b", name: "Budi", have: 0, need: 1 }]);
    expect(photoStudentsOf(mid, [{ id: "e1" }])).toEqual([{ id: "a", name: "Ana", have: 3, need: 3 }, { id: "b", name: "Budi", have: 1, need: 3 }]);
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
    expect(sectionsOf(narrative, undefined, undefined, undefined, { done: true, started: true }).find((row) => row.key === PHOTOS_KEY)).toMatchObject({ label: "Photos", own: true, done: true });
    expect(sectionsOf({ ...narrative, can_add_event: false }, undefined, undefined, undefined, { done: false, started: false }).find((row) => row.key === PHOTOS_KEY)).toMatchObject({ own: false, done: false });
  });

  it("shows one student at a time with how many students have every photo, and moves to another", async () => {
    const state = new ClassNarrativeState("class", "2026-12");
    state.narrative = { status: "DRAFT" } as unknown as ClassNarrative;
    const onstudent = vi.fn();
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>(() => {})));
    render(NarrativePhotosSheet, { state, classId: "class", kind: NarrativeKind.MONTHLY, key: "2026-12", students: photoStudentsOf(monthly), studentId: "b", onstudent });

    expect(screen.getByRole("heading", { name: /Photos/ })).toBeInTheDocument();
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
