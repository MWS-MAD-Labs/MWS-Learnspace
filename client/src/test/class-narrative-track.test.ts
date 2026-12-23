import { describe, expect, it } from "vitest";
import { NarrativeStatus } from "#lib/constants/class-narrative.ts";
import { namesOf, narrativeTrack, narrativeWaiting, withStatus } from "#lib/utils/class-narrative.ts";
import type { ClassNarrative } from "#lib/validation/class-narrative.ts";

const subject = (name: string, done: boolean) => ({ subject_id: name, subject_name: name, homeroom_held: false, scale: null, focus: "", objectives: [], objective_levels: {}, version: 1, done, revision_parts: [], revision_levels: [], can_reopen: false, has_writer: true, writers: [], can_write: true, groups: [] });
const narrative = (status: ClassNarrative["status"], subjects: ReturnType<typeof subject>[], delivery: ClassNarrative["delivery"] = null): ClassNarrative => ({ status, version: 1, grades: [], selected_grade_id: null, summary: null, sees_all: true, progress: null, sections: [], token_gaps: [], religion_gaps: [], can_return: false, scale: [], subjects, events: [], can_add_event: false, can_decide: false, teaches_class: false, review: { phases: [], phase: null, blocked: null }, delivery });
const review = (decision: string, comment = "") => ({ decision, comment, actor_name: "Editor", created_at: "2026-11-05T03:00:00.000Z", narrative_version: 1 }) as never;

describe("where the narrative goes next", () => {
  it("says which subjects are still to be done and that nothing else has begun", () => {
    const steps = narrativeTrack(narrative(NarrativeStatus.DRAFT, [subject("Math", true), subject("Art", false)]), []);
    expect(steps.map((step) => step.key)).toEqual(["subjects", "editor", "reports", "guardians"]);
    expect(steps[0]!.details).toEqual(["1 of 2 subjects done", "Waiting for Art"]);
    expect(steps.slice(1).map((step) => step.status)).toEqual(["Not yet", "Not yet", "Not yet"]);
  });

  it("waits for the editor once every subject is done, and tells why it came back", () => {
    const waiting = narrativeTrack(narrative(NarrativeStatus.EDITOR_REVIEW, [subject("Math", true)]), []);
    expect([waiting[0]!.status, waiting[1]!.status]).toEqual(["Done", "Waiting"]);
    const back = narrativeTrack(narrative(NarrativeStatus.REVISION_REQUESTED, [subject("Math", false)]), [review("REVISION_REQUESTED", "Fix the grammar.")]);
    expect(back[1]).toMatchObject({ status: "Revision requested", details: ["Fix the grammar."] });
  });

  it("goes on to the reports and the guardians once it is approved", () => {
    const approved = narrativeTrack(narrative(NarrativeStatus.APPROVED, [subject("Math", true)], { state: "SCHEDULED", send_on: "2026-11-30", note: null, photos: null, checks: null }), [review("APPROVED")]);
    expect(approved.map((step) => step.status)).toEqual(["Done", "Approved", "Done", "Scheduled"]);
    expect(approved[3]!.details[0]).toContain("Goes out on");
    expect(narrativeTrack(narrative(NarrativeStatus.APPROVED, [subject("Math", true)], { state: "SENT", send_on: null, note: null, photos: null, checks: null }), [])[3]!.status).toBe("Sent");
  });

  it("shortens the list of subjects still to be done", () => {
    expect(namesOf(["English"])).toBe("English");
    expect(namesOf(["English", "Math"])).toBe("English and Math");
    expect(namesOf(["English", "Math", "Art"])).toBe("English, Math and Art");
    expect(namesOf(["English", "Math", "Art", "Science", "Mindfulness"])).toBe("English, Math and 3 more");
  });

  it("marks a month in its picker with a dot of where its narrative stands, grey while there is none", () => {
    expect(withStatus("2026-11", "November 2026", "APPROVED")).toEqual({ value: "2026-11", label: "November 2026", tone: "success", hint: "Approved" });
    expect(withStatus("2026-12", "December 2026", undefined)).toMatchObject({ tone: "neutral", hint: "Not Started" });
  });

  it("shows one waiting section directly and several as a compact list", () => {
    expect(narrativeWaiting([{ name: "English", writers: ["Guru Mapel TK Ayu"] }])).toEqual({ direct: "Waiting for English · Guru Mapel TK Ayu", count: 1, items: [] });
    expect(narrativeWaiting([{ name: "English", writers: ["Ayu"] }, { name: "Science", writers: ["Rina", "Dian"] }])).toEqual({
      direct: null,
      count: 2,
      items: [{ label: "English", hint: "Ayu" }, { label: "Science", hint: "Rina, Dian" }],
    });
  });
});
