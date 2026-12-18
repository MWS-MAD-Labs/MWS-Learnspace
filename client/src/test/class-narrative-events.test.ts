import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import NarrativeEventAdd from "#lib/components/class-narrative/NarrativeEventAdd.svelte";
import NarrativeEventSheet from "#lib/components/class-narrative/NarrativeEventSheet.svelte";
import { eventKey, eventOfKey, NarrativeKind } from "#lib/constants/class-narrative.ts";
import { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
import { revisionLabel } from "#lib/utils/class-narrative.ts";
import { sectionsOf } from "#lib/utils/class-narrative-sections.ts";
import type { ClassNarrative, NarrativeEvent } from "#lib/validation/class-narrative.ts";
import type { MidOverview } from "#lib/validation/mid-report.ts";
import { mockApi } from "./academic-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto: vi.fn(), afterNavigate: () => undefined }));

const EVENT = "e1000000-0000-4000-8000-000000000001";
const event = (over: Partial<NarrativeEvent> = {}): NarrativeEvent => ({ id: EVENT, title: "Independence Day", text: "", version: 1, done: false, can_write: true, can_reopen: false, ...over });
const narrative = (events: NarrativeEvent[], canAdd = true) =>
  ({ status: "DRAFT", version: 1, scale: ["Exploring", "Emerging", "Thriving"], summary: null, sees_all: true, progress: null, subjects: [], events, can_add_event: canAdd, can_decide: false, review: { phases: [], phase: null }, delivery: null }) as unknown as ClassNarrative;
const stateWith = (events: NarrativeEvent[], canAdd = true) => {
  const state = new ClassNarrativeState("class", "semester", NarrativeKind.MID_SEMESTER);
  // As the page reads it: the drafts start from what was saved.
  (state as unknown as { take: (value: ClassNarrative) => void }).take(narrative(events, canAdd));
  return state;
};

describe("the events of a Mid Semester or Semester narrative", () => {
  it("holds the photo of the event for each student, saying how many have one", () => {
    mockApi({});
    const state = stateWith([event()]);
    state.overview = { students: [{ id: "a", full_name: "Ana Lestari", photos: { formal: true, signature: true, gallery: { [EVENT]: 1 } } }, { id: "b", full_name: "Budi Santoso", photos: { formal: false, signature: false, gallery: {} } }] } as unknown as MidOverview;
    render(NarrativeEventSheet, { state, event: state.narrative!.events[0]!, period: "Semester 1" });

    expect(screen.getByRole("heading", { name: "Photos" })).toBeTruthy();
    expect(screen.getByText("1 of 2 have a photo")).toBeTruthy();
    // The first student still without a photo is shown.
    expect(screen.getByRole("button", { name: /^Student/ })).toHaveTextContent("Budi Santoso · 0/1");
    vi.unstubAllGlobals();
  });

  it("are listed under Excellence after the subjects, each its own page", () => {
    const rows = sectionsOf(narrative([event({ text: "We raised the flag." }), event({ id: "e2", title: "Book Week", done: true, can_write: false })]));
    expect(rows.map((row) => [row.key, row.label, row.group, row.started, row.done])).toEqual([
      [eventKey(EVENT), "Independence Day", "Excellence", true, false],
      ["event:e2", "Book Week", "Excellence", false, true],
    ]);
    expect(eventOfKey(eventKey(EVENT))).toBe(EVENT);
    expect(eventOfKey("m")).toBeNull();
    expect(revisionLabel({ scope: "EVENT", event_id: EVENT }, [], [event()])).toBe("Excellence · Independence Day");
  });

  it("is written by its name and one text: Save after a change, Done once saved with words, and Delete", async () => {
    const state = stateWith([event()]);
    render(NarrativeEventSheet, { state, event: state.narrative!.events[0]!, period: "Semester 1" });
    const user = userEvent.setup();

    expect(screen.getByText("Write the narrative of the event")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Done" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Delete Event" })).toBeTruthy();
    expect(screen.getByText("16/80")).toBeTruthy();

    await user.type(screen.getByRole("textbox", { name: "What the class did, for every student" }), "#N raised the flag.");
    expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
    // Done waits for the words to be saved.
    expect(screen.getByRole("button", { name: "Done" })).toBeDisabled();
    await user.clear(screen.getByRole("textbox", { name: "Event" }));
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  });

  it("is read by who does not write it, with Reopen for the homeroom teacher once done", () => {
    const state = stateWith([event({ text: "We raised the flag.", done: true, can_write: false, can_reopen: true })]);
    render(NarrativeEventSheet, { state, event: state.narrative!.events[0]!, period: "Semester 1" });

    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.getByText("We raised the flag.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Reopen" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Delete Event" })).toBeNull();
  });

  it("is added from the Add of the Excellence group, which asks for the name first and is off for who may not add one", async () => {
    const state = stateWith([]);
    render(NarrativeEventAdd, { state, open: true, onadded: () => undefined });
    const user = userEvent.setup();
    expect(screen.getByRole("button", { name: "Add" })).toBeDisabled();
    await user.type(screen.getByRole("textbox", { name: "Event" }), "Book Week");
    expect(screen.getByRole("button", { name: "Add" })).toBeEnabled();

    const reader = stateWith([], false);
    expect(reader.canAddEvent).toBe(false);
  });

  it("holds Done while the text has a word between braces nothing fills, and names it", () => {
    const state = stateWith([event({ text: "{nick_name} waved to {fater}." })]);
    render(NarrativeEventSheet, { state, event: state.narrative!.events[0]!, period: "Semester 1" });

    expect(screen.getByText("Not on the Insert Word list: {fater}")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Done" })).toBeDisabled();
    expect(stateWith([event({ text: "{nick_name} waved to {mother}." })]).canMarkEventDone(EVENT)).toBe(true);
  });
});
