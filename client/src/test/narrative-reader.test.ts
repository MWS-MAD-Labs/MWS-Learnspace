import { render, screen } from "@testing-library/svelte";
import { describe, expect, it } from "vitest";
import { FinalCheckKey, NarrativeKind, ReviewBlock } from "#lib/constants/class-narrative.ts";
import { ReportScale } from "#lib/constants/class-report.ts";
import { LevelTone } from "#lib/constants/ui.ts";
import { objectiveCode, objectiveLevels, reviewQueue, subjectMeta } from "#lib/utils/narrative-reader.ts";
import type { NarrativeSubject } from "#lib/validation/class-narrative.ts";
import type { ReportTrackerItem } from "#lib/validation/class-report.ts";

const { default: Reader } = await import("#lib/components/class-narrative/NarrativeObjectiveReader.svelte");

const students = [{ id: "a", full_name: "Ana Lestari" }, { id: "b", full_name: "Budi Santoso" }, { id: "c", full_name: "Citra Ayu" }];
const subject = (overrides: Partial<NarrativeSubject> = {}): NarrativeSubject => ({
  subject_id: "s", subject_name: "Mathematics", homeroom_held: false, by_religion: false, scale: ReportScale.EXPLORING, focus: "", version: 1, done: false, revision_parts: [], revision_levels: [], can_reopen: false, has_writer: true, can_write: false, groups: [],
  writers: [{ person_id: "p", name: "Rina Hapsari" }],
  objectives: [{ id: "o1", text: "Count to 100." }, { id: "o2", text: "Add and subtract to 20." }],
  objective_levels: { o1: { a: 3, b: 1 }, o2: { a: 2, b: 2 } },
  ...overrides,
});
const item = (id: string, name: string, waiting: boolean | null): ReportTrackerItem =>
  ({ class: { id, name, grade_name: "Grade 1", unit_name: "Primary" }, homeroom: [], kind: "MONTHLY", semester: null, report: { narrative_status: "EDITOR_REVIEW", delivery_state: null, send_on: null, progress: null, review: waiting === null ? null : { phase: 0, phases: 1, reviewers: [], waiting_for_me: waiting, version: 1 } } }) as ReportTrackerItem;

describe("the reader of a narrative", () => {
  it("puts the students of the class at each of the three levels of an objective, and leaves out who has none yet", () => {
    const levels = objectiveLevels(subject(), "o1", students);
    expect(levels.map((level) => [level.label, level.tone, level.students.map((row) => row.label)])).toEqual([
      ["Exploring", LevelTone.LOW, ["Budi Santoso"]],
      ["Emerging", LevelTone.MID, []],
      ["Thriving", LevelTone.HIGH, ["Ana Lestari"]],
    ]);
    expect(objectiveCode(1)).toBe("O2");
  });

  it("says who writes a subject, for how many students, and on what scale", () => {
    expect(subjectMeta(subject(), 21)).toBe("Written by Rina Hapsari · 21 students · Exploring Scale");
    expect(subjectMeta(subject({ writers: [], scale: null }), 3)).toBe("Written by Nobody · 3 students");
  });

  it("steps through the classes still waiting for the person, in the order of the tracker", () => {
    const items = [item("1", "Grade 1 Alpha", true), item("2", "Grade 1 Beta", false), item("3", "Grade 2 Alpha", true), item("4", "Grade 3 Alpha", true), item("5", "Grade 4 Alpha", null)];
    const here = reviewQueue(items, NarrativeKind.MONTHLY, "3");
    expect([here.text, here.previous?.class.name, here.next?.class.name]).toEqual(["2 of 3 to review", "Grade 1 Alpha", "Grade 3 Alpha"]);
    // A class that does not wait for the person leads to the first that does.
    const other = reviewQueue(items, NarrativeKind.MONTHLY, "2");
    expect([other.text, other.previous, other.next?.class.name]).toEqual(["3 to review", null, "Grade 1 Alpha"]);
  });

  it("shows each objective on its own row with its code, its full text, and a count for each level that opens the students", () => {
    render(Reader, { subject: subject(), students });

    expect(screen.getByRole("heading", { name: "Mathematics" })).toBeInTheDocument();
    expect(screen.getByText("O1")).toBeInTheDocument();
    expect(screen.getByText("Add and subtract to 20.")).toBeInTheDocument();
    expect(screen.getAllByRole("img")[1]).toHaveAccessibleName("0 Exploring, 2 Emerging, 0 Thriving");
    expect(screen.getAllByRole("button", { name: "1 Thriving" })).toHaveLength(1);
  });
});

describe("the way of a narrative to the families as a short list", async () => {
  const { narrativeSteps } = await import("#lib/utils/class-narrative.ts");
  const { StepState } = await import("#lib/constants/ui.ts");
  const { NarrativeStatus } = await import("#lib/constants/class-narrative.ts");
  const base = {
    summary: null, sees_all: true, sections: [], token_gaps: [], can_return: false, teaches_class: false, progress: { done: 1, total: 2, pending: [{ key: "t", name: "Art", writers: ["Ayu"] }] }, version: 1, scale: ["Exploring", "Emerging", "Thriving"], events: [], can_add_event: false, can_decide: true, delivery: null,
    subjects: [subject({ done: true }), subject({ subject_id: "t", done: false })],
    review: { phases: [{ position: 0, name: null, reviewers: [{ id: "5b000000-0000-4000-8000-000000000001", name: "Hendra Gunawan", approved: false }] }, { position: 1, name: null, reviewers: [{ id: "5b000000-0000-4000-8000-000000000002", name: "Yosef Hartono", approved: false }] }], phase: null, blocked: null },
  };

  it("is at the teachers while it is written, then at each phase of the review, then sent", () => {
    const writing = narrativeSteps({ ...base, status: NarrativeStatus.DRAFT }, []);
    expect(writing.map((step) => [step.label, step.state, step.meta])).toEqual([
      ["Written by the Teachers", StepState.CURRENT, "1 of 2 sections done"],
      ["Review, Phase 1", StepState.OPEN, "Hendra Gunawan"],
      ["Review, Phase 2", StepState.OPEN, "Yosef Hartono"],
      ["Sent to Parents", StepState.OPEN, "After approval"],
    ]);
    const second = narrativeSteps({ ...base, status: NarrativeStatus.EDITOR_REVIEW, progress: { done: 2, total: 2, pending: [] }, review: { ...base.review, phase: 1 } }, [{ id: "r1", decision: "SUBMITTED", comment: "", phase: null, actor_name: "Rina", created_at: "2026-12-05T02:12:00Z" }]);
    expect(second.map((step) => step.state)).toEqual([StepState.DONE, StepState.DONE, StepState.CURRENT, StepState.OPEN]);
    expect(second[0]!.meta).toBe("5 Dec");
    const sent = narrativeSteps({ ...base, status: NarrativeStatus.APPROVED, delivery: { state: "SENT", send_on: "2026-12-31", note: null, photos: null, checks: null } }, []);
    expect(sent.map((step) => step.state)).toEqual([StepState.DONE, StepState.DONE, StepState.DONE, StepState.DONE]);
  });

  it("has a Final Check for a monthly report from the review on, before the reviewers, where every student needs a photo", () => {
    const steps = (status: Parameters<typeof narrativeSteps>[0]["status"], delivery: { state: string; send_on: string; note: null; photos: { have: number; total: number } } | null) =>
      narrativeSteps({ ...base, status, delivery } as Parameters<typeof narrativeSteps>[0], [], true).find((step) => step.key === "final-check");
    expect(steps(NarrativeStatus.DRAFT, null)).toMatchObject({ label: "Final Check", state: StepState.OPEN, meta: "During review" });
    // The photos are the audit before the last phase, the sign-off: counted from the review on, the step at hand only from the last phase.
    const photos = { state: "SCHEDULED", send_on: "2099-12-31", note: null, photos: { have: 0, total: 2 } };
    expect(steps(NarrativeStatus.EDITOR_REVIEW, photos)).toMatchObject({ state: StepState.OPEN, meta: "Photos 0 of 2" });
    const atSignOff = narrativeSteps({ ...base, status: NarrativeStatus.EDITOR_REVIEW, delivery: { ...photos, checks: null }, review: { ...base.review, phase: 1 } } as Parameters<typeof narrativeSteps>[0], [], true);
    expect(atSignOff.find((step) => step.key === "final-check")).toMatchObject({ state: StepState.CURRENT, meta: "Photos 0 of 2" });
    expect(atSignOff.map((step) => step.key)).toEqual(["written", "phase-0", "final-check", "phase-1", "sent"]);
    const named = { ...base.review, phases: base.review.phases.map((phase, at) => ({ ...phase, name: at === 1 ? "Principal Sign-off" : null })) };
    expect(narrativeSteps({ ...base, status: NarrativeStatus.EDITOR_REVIEW, review: named } as Parameters<typeof narrativeSteps>[0], [], true).map((step) => step.label)).toEqual(["Written by the Teachers", "Review, Phase 1", "Final Check", "Principal Sign-off", "Sent to Parents"]);
    // One phase: the check comes before it, as it always did.
    const single = { phases: [{ position: 0, name: null, reviewers: [] }], phase: 0, blocked: null };
    const one = narrativeSteps({ ...base, status: NarrativeStatus.EDITOR_REVIEW, delivery: { ...photos, checks: null }, review: single } as Parameters<typeof narrativeSteps>[0], [], true);
    expect(one.map((step) => step.key)).toEqual(["written", "final-check", "phase-0", "sent"]);
    expect(one[1]).toMatchObject({ state: StepState.CURRENT });
    // With no phases set for the report, the review step says nobody decides yet.
    const unset = narrativeSteps({ ...base, status: NarrativeStatus.EDITOR_REVIEW, review: { ...single, blocked: ReviewBlock.NO_PHASES } } as Parameters<typeof narrativeSteps>[0], [], true);
    expect(unset.find((step) => step.key === "phase-0")).toMatchObject({ label: "Editor Review", meta: "No reviewer set" });
    const left = narrativeSteps({ ...base, status: NarrativeStatus.EDITOR_REVIEW, review: { ...single, blocked: ReviewBlock.NO_REVIEWER_LEFT } } as Parameters<typeof narrativeSteps>[0], [], true);
    expect(left.find((step) => step.key === "phase-0")).toMatchObject({ meta: "No reviewer left" });
    expect(steps(NarrativeStatus.APPROVED, { state: "SCHEDULED", send_on: "2099-12-31", note: null, photos: { have: 1, total: 2 } })).toMatchObject({ state: StepState.CURRENT, meta: "Photos 1 of 2" });
    expect(steps(NarrativeStatus.APPROVED, { state: "SCHEDULED", send_on: "2099-12-31", note: null, photos: { have: 2, total: 2 } })).toMatchObject({ state: StepState.DONE, meta: "All checked" });
    // Its day came while photos are missing: it waits, and says so.
    const held = narrativeSteps({ ...base, status: NarrativeStatus.APPROVED, delivery: { state: "SCHEDULED", send_on: "2020-01-31", note: null, photos: { have: 1, total: 2 }, checks: null } }, [], true);
    expect(held.at(-1)).toMatchObject({ label: "Sent to Parents", state: StepState.OPEN, meta: "Waiting for photos" });
    // Without asking for it, there is no Final Check step.
    expect(narrativeSteps({ ...base, status: NarrativeStatus.APPROVED }, []).some((step) => step.key === "final-check")).toBe(false);
  });

  it("has a Final Check for a Mid Semester or Semester report: the formal, signature and Excellence photos, each counted, only the short ones told", () => {
    const checks = [
      { key: FinalCheckKey.FORMAL, have: 3, total: 3 },
      { key: FinalCheckKey.SIGNATURE, have: 1, total: 3 },
      { key: FinalCheckKey.EXCELLENCE, have: 0, total: 3 },
    ];
    const step = (list: typeof checks) => narrativeSteps({ ...base, status: NarrativeStatus.APPROVED, delivery: { state: "SCHEDULED", send_on: "2099-12-31", note: null, photos: null, checks: list } }, [], true).find((entry) => entry.key === "final-check");
    expect(step(checks)).toMatchObject({ state: StepState.CURRENT, meta: "Signature Photos 1 of 3 · Excellence Photos 0 of 3" });
    expect(step(checks.map((check) => ({ ...check, have: 3 })))).toMatchObject({ state: StepState.DONE, meta: "All checked" });
  });
});
