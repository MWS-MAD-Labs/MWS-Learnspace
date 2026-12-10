import { render, screen } from "@testing-library/svelte";
import { describe, expect, it } from "vitest";
import { NarrativeKind } from "#lib/constants/class-narrative.ts";
import { ReportScale } from "#lib/constants/class-report.ts";
import { LevelTone } from "#lib/constants/ui.ts";
import { objectiveCode, objectiveLevels, reviewQueue, subjectMeta } from "#lib/utils/narrative-reader.ts";
import type { NarrativeSubject } from "#lib/validation/class-narrative.ts";
import type { ReportTrackerItem } from "#lib/validation/class-report.ts";

const { default: Reader } = await import("#lib/components/class-narrative/NarrativeObjectiveReader.svelte");

const students = [{ id: "a", full_name: "Ana Lestari" }, { id: "b", full_name: "Budi Santoso" }, { id: "c", full_name: "Citra Ayu" }];
const subject = (overrides: Partial<NarrativeSubject> = {}): NarrativeSubject => ({
  subject_id: "s", subject_name: "Mathematics", homeroom_held: false, scale: ReportScale.EXPLORING, focus: "", version: 1, done: false, can_reopen: false, has_writer: true, can_write: false, groups: [],
  writers: [{ person_id: "p", name: "Rina Hapsari" }],
  objectives: [{ id: "o1", text: "Count to 100." }, { id: "o2", text: "Add and subtract to 20." }],
  objective_levels: { o1: { a: 3, b: 1 }, o2: { a: 2, b: 2, c: 0 } },
  ...overrides,
});
const item = (id: string, name: string, waiting: boolean | null): ReportTrackerItem =>
  ({ class: { id, name, grade_name: "Grade 1", unit_name: "Primary" }, homeroom: [], semester: null, reports: { monthly: { narrative_status: "EDITOR_REVIEW", delivery_state: null, send_on: null, progress: null, review: waiting === null ? null : { phase: 0, phases: 1, reviewers: [], waiting_for_me: waiting } }, mid_semester: null, semester: null } }) as ReportTrackerItem;

describe("the reader of a narrative", () => {
  it("puts the students of the class at each level of an objective, and those not assessed last", () => {
    const levels = objectiveLevels(subject(), "o1", students);
    expect(levels.map((level) => [level.label, level.tone, level.students.map((row) => row.label)])).toEqual([
      ["Exploring", LevelTone.LOW, ["Budi Santoso"]],
      ["Emerging", LevelTone.MID, []],
      ["Thriving", LevelTone.HIGH, ["Ana Lestari"]],
      ["Not Assessed", LevelTone.NONE, ["Citra Ayu"]],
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
    expect(screen.getAllByRole("img")[1]).toHaveAccessibleName("0 Exploring, 2 Emerging, 0 Thriving, 1 Not Assessed");
    expect(screen.getAllByRole("button", { name: "1 Thriving" })).toHaveLength(1);
  });
});
