import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import NarrativeSubjectSheet from "#lib/components/class-narrative/NarrativeSubjectSheet.svelte";
import { NarrativeKind } from "#lib/constants/class-narrative.ts";
import { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
import { draftOf, requestOf, scaleLevels } from "#lib/utils/class-narrative.ts";
import type { ClassNarrative, NarrativeSubject } from "#lib/validation/class-narrative.ts";
import type { MidOverview } from "#lib/validation/mid-report.ts";
import { mockApi } from "./academic-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto: vi.fn(), afterNavigate: () => undefined }));

const SCALE = ["Exploring", "Emerging", "Thriving", "Bridging Over"];
const math = (over: Partial<NarrativeSubject> = {}) =>
  ({ subject_id: "m", subject_name: "Numeracy", homeroom_held: false, scale: null, focus: "", objectives: [], objective_levels: {}, version: 1, done: false, can_reopen: false, has_writer: true, writers: [], can_write: true, groups: [], ...over }) as NarrativeSubject;

const stateWith = (subject: NarrativeSubject) => {
  const state = new ClassNarrativeState("class", "semester", NarrativeKind.MID_SEMESTER);
  state.narrative = { status: "DRAFT", version: 1, scale: SCALE, summary: null, sees_all: true, progress: null, subjects: [subject], can_decide: false, review: { phases: [], phase: null }, delivery: null } as unknown as ClassNarrative;
  state.students = [{ id: "a", full_name: "Ana Lestari" }, { id: "b", full_name: "Budi Santoso" }];
  state.drafts = { m: draftOf(subject, scaleLevels(SCALE)) };
  return state;
};

describe("a subject of a Mid Semester or Semester narrative", () => {
  it("holds the gallery of its activity for each student, one at a time, and a monthly subject has none", async () => {
    mockApi({});
    const state = stateWith(math());
    state.overview = { students: [{ id: "a", full_name: "Ana Lestari", photos: { formal: true, signature: true, gallery: { m: 2 } } }, { id: "b", full_name: "Budi Santoso", photos: { formal: false, signature: false, gallery: {} } }] } as unknown as MidOverview;
    const { unmount } = render(NarrativeSubjectSheet, { state, subject: state.narrative!.subjects[0]!, level: null, period: "Semester 1" });

    expect(screen.getByRole("heading", { name: "Photos" })).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: /^Student/ }));
    expect(await screen.findByRole("option", { name: "Ana Lestari · 2 photos" })).toBeTruthy();
    expect(screen.getByRole("option", { name: "Budi Santoso · 0 photos" })).toBeTruthy();
    unmount();

    const monthly = new ClassNarrativeState("class", "2026-11", NarrativeKind.MONTHLY);
    monthly.narrative = state.narrative;
    monthly.drafts = state.drafts;
    render(NarrativeSubjectSheet, { state: monthly, subject: state.narrative!.subjects[0]!, level: null, period: "November 2026" });
    expect(screen.queryByRole("heading", { name: "Photos" })).toBeNull();
    vi.unstubAllGlobals();
  });

  it("has a page for every level of the scale of the unit, and sends only the levels a student is in", () => {
    const draft = draftOf(math({ groups: [{ level: 2, is_rest: true, student_ids: [], texts: { accomplishments: "#N counts." } }] }), scaleLevels(SCALE));
    expect(draft.groups.map((group) => group.level)).toEqual([1, 2, 3, 4]);
    expect(requestOf(draft, 1).groups).toEqual([{ level: 2, is_rest: true, student_ids: [], texts: { accomplishments: "#N counts." } }]);
  });

  it("writes the Subject Summary for the whole class, and says what is missing before Done", () => {
    const state = stateWith(math());
    render(NarrativeSubjectSheet, { state, subject: state.narrative!.subjects[0]!, level: null, period: "Semester 1" });

    expect(screen.getByRole("heading", { name: /Subject Summary/ })).toBeTruthy();
    expect(screen.getByText("Numeracy · Same for the whole class")).toBeTruthy();
    expect(screen.getByRole("textbox", { name: "Subject Summary" })).toBeTruthy();
    expect(screen.queryByText("What the class learned in this subject")).toBeNull();
    expect(screen.getByText("Write the Subject Summary")).toBeTruthy();
  });

  it("chooses the students of a level the way the homeroom summary does, with the five parts of the report", async () => {
    const state = stateWith(math());
    render(NarrativeSubjectSheet, { state, subject: state.narrative!.subjects[0]!, level: 4, period: "Semester 1" });
    const user = userEvent.setup();

    expect(screen.getByRole("heading", { name: /Level 4/ })).toBeTruthy();
    expect(screen.getByText("Numeracy · Bridging Over")).toBeTruthy();
    expect(screen.getByRole("radio", { name: "Selected Students" })).toBeChecked();
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    await user.click(screen.getByRole("radio", { name: "Everyone" }));

    expect(state.draft("m").groups.find((group) => group.level === 4)?.is_rest).toBe(true);
    expect(screen.getAllByRole("tab").map((tab) => tab.textContent?.trim())).toEqual(["Accomplishments", "Areas of Growth", "Classroom Support", "Parental Support", "Positive Note"]);
    await user.type(screen.getByRole("textbox", { name: "Accomplishments" }), "Counts well.");
    expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
  });
});
