import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import NarrativePhotoRevisionDialog from "#lib/components/class-narrative/NarrativePhotoRevisionDialog.svelte";
import { MidPhotoSection } from "#lib/constants/class-report.ts";
import { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
import { photoPointOf, revisionLabel, revisionSectionKey } from "#lib/utils/class-narrative.ts";
import { REPORT_PHOTOS_ID } from "#lib/utils/class-report.ts";
import { midEventSectionId, midSectionId } from "#lib/utils/mid-report.ts";
import type { ClassNarrative } from "#lib/validation/class-narrative.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto: vi.fn(), afterNavigate: () => undefined }));

const ANA = "a0000000-0000-4000-8000-000000000001";
const stateOf = (fields: Record<string, unknown>) => {
  const state = new ClassNarrativeState("class", "2026-12");
  state.narrative = { status: "EDITOR_REVIEW", version: 1, summary: null, sees_all: false, can_add_event: false, events: [], subjects: [{ subject_id: "dance", subject_name: "Dance" }], can_decide: false, review: { phases: [], phase: null }, delivery: null, ...fields } as unknown as ClassNarrative;
  return state;
};

describe("a point about the photos of one student", () => {
  it("is offered only from a section with photos: the highlights, the formal and signature photo, the gallery of an activity, the photo of an event", () => {
    expect(photoPointOf(REPORT_PHOTOS_ID, ANA)).toEqual({ scope: "PHOTO", student_id: ANA });
    expect(photoPointOf(MidPhotoSection.FORMAL, ANA)).toEqual({ scope: "PHOTO", student_id: ANA });
    expect(photoPointOf(MidPhotoSection.SIGNATURE, ANA)).toEqual({ scope: "PHOTO", student_id: ANA });
    expect(photoPointOf(midSectionId("dance"), ANA)).toEqual({ scope: "PHOTO", student_id: ANA, subject_id: "dance" });
    expect(photoPointOf(midEventSectionId("e1"), ANA)).toEqual({ scope: "PHOTO", student_id: ANA, event_id: "e1" });
    expect(photoPointOf("mid-health", ANA)).toBeNull();
    expect(photoPointOf(REPORT_PHOTOS_ID, "")).toBeNull();
  });

  it("is named by the student, and by the activity or the event of the photo", () => {
    const students = [{ id: ANA, full_name: "Ana Lestari" }];
    expect(revisionLabel({ scope: "PHOTO", student_id: ANA }, [], [], [], students)).toBe("Photo · Ana Lestari");
    expect(revisionLabel({ scope: "PHOTO", student_id: ANA, subject_id: "dance" }, [{ subject_id: "dance", subject_name: "Dance" }], [], [], students)).toBe("Photo · Ana Lestari · Dance");
    expect(revisionLabel({ scope: "PHOTO", student_id: ANA, event_id: "e1" }, [], [{ id: "e1", title: "Independence Day" }], [], students)).toBe("Photo · Ana Lestari · Independence Day");
    expect(revisionSectionKey({ scope: "PHOTO", student_id: ANA, subject_id: "dance" })).toBe("dance");
  });

  it("belongs to the homeroom teacher, or in the gallery of an activity to its writers", () => {
    const homeroom = stateOf({ can_add_event: true, subjects: [] });
    expect(homeroom.revisionMine({ scope: "PHOTO", student_id: ANA })).toBe(true);
    expect(homeroom.revisionMine({ scope: "PHOTO", student_id: ANA, subject_id: "dance" })).toBe(false);
    const writer = stateOf({});
    expect(writer.revisionMine({ scope: "PHOTO", student_id: ANA })).toBe(false);
    expect(writer.revisionMine({ scope: "PHOTO", student_id: ANA, subject_id: "dance" })).toBe(true);
  });

  it("has a dialog of its own, apart from the one of the other points", () => {
    const state = stateOf({ can_decide: true });
    state.openRevision({ scope: "PHOTO", student_id: ANA }, "", "");
    expect(state.askingPhoto).toBe(true);
    state.openRevision({ scope: "GENERAL" }, "", "");
    expect(state.askingPhoto).toBe(false);
  });

  it("is written only by a reviewer while the narrative waits for them, and kept with the other points", async () => {
    expect(stateOf({ can_decide: false }).canRevisePhotos).toBe(false);
    expect(stateOf({ can_decide: true, status: "APPROVED" }).canRevisePhotos).toBe(false);
    const state = stateOf({ can_decide: true });
    expect(state.canRevisePhotos).toBe(true);
    state.openPhotoRevision({ scope: "PHOTO", student_id: ANA });
    render(NarrativePhotoRevisionDialog, { state });

    const add = screen.getByRole("button", { name: "Add Point" });
    expect(add).toBeDisabled();
    await userEvent.type(screen.getByRole("textbox"), "Use a clearer photo.");
    await userEvent.click(add);
    expect(state.revisionItems).toEqual([{ target: { scope: "PHOTO", student_id: ANA }, comment: "Use a clearer photo." }]);
    expect(state.asking).toBe(false);
  });
});
