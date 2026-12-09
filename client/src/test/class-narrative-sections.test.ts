import { describe, expect, it } from "vitest";
import { SUMMARY_KEY } from "#lib/constants/class-narrative.ts";
import { neighbours, pickLevel, pickSection, sectionOptions, sectionStatus, sectionsOf, showsSections, showsWords } from "#lib/utils/class-narrative-sections.ts";
import { draftOfSummary, levelName, summaryDoneProblemsOf, summaryRequestOf } from "#lib/utils/class-narrative.ts";
import { ReportScale } from "#lib/constants/class-report.ts";
import type { ClassNarrative } from "#lib/validation/class-narrative.ts";

const subject = (id: string, name: string, over: Record<string, unknown> = {}) => ({ subject_id: id, subject_name: name, homeroom_held: false, writers: [], focus: "", objectives: [], objective_levels: {}, version: 0, done: false, can_reopen: false, has_writer: true, can_write: false, groups: [], ...over });
const summary = (over: Record<string, unknown> = {}) => ({ version: 0, focus_general: "", done: false, can_reopen: false, has_writer: true, writers: [], can_write: false, groups: [], ...over });
const narrative = (subjects: unknown[], withSummary: unknown = summary()) => ({ summary: withSummary, status: null, version: 0, subjects, can_decide: false, review: { phases: [], phase: null }, delivery: null }) as unknown as ClassNarrative;

describe("the sections of the narrative page", () => {
  it("lists the homeroom summary first, then the subjects, and none for a period narrative's missing summary", () => {
    expect(sectionsOf(narrative([subject("m", "Math"), subject("b", "Bahasa")])).map((row) => row.key)).toEqual([SUMMARY_KEY, "m", "b"]);
    expect(sectionsOf(narrative([subject("m", "Math")], null)).map((row) => row.key)).toEqual(["m"]);
  });

  it("opens the one asked for, else the first the person still writes, else the first they write, else the first", () => {
    const sections = sectionsOf(narrative([subject("m", "Math", { done: true, can_reopen: true }), subject("b", "Bahasa", { can_write: true }), subject("c", "CB")]));
    expect(pickSection(sections, "c")).toBe("c");
    expect(pickSection(sections, "nope")).toBe("b");
    expect(pickSection(sectionsOf(narrative([subject("m", "Math", { done: true, can_reopen: true })])), null)).toBe("m");
    expect(pickSection(sectionsOf(narrative([subject("m", "Math"), subject("b", "Bahasa")])), null)).toBe(SUMMARY_KEY);
    expect(pickSection([], null)).toBe("");
  });

  it("names the first writer of a section and how many more", () => {
    const writers = (names: string[]) => names.map((name, index) => ({ person_id: String(index), name }));
    const rows = sectionsOf(narrative([subject("m", "Math", { writers: writers(["Dimas"]) }), subject("b", "Bahasa", { writers: writers(["Rina", "Sari", "Ayu"]) }), subject("c", "CB")], summary({ writers: writers(["Wali"]) })));
    expect(rows.map((row) => row.writer)).toEqual(["Wali", "Dimas", "Rina +2", ""]);
  });

  it("steps to the previous and the next section, and has none past either end", () => {
    const sections = sectionsOf(narrative([subject("m", "Math")]));
    expect(neighbours(sections, SUMMARY_KEY)).toEqual({ previous: null, next: "m" });
    expect(neighbours(sections, "m")).toEqual({ previous: SUMMARY_KEY, next: null });
  });

  it("shows the picker only for more than one section, and marks done and own ones", () => {
    expect(showsSections(sectionsOf(narrative([], null)))).toBe(false);
    expect(showsSections(sectionsOf(narrative([subject("m", "Math")], null)))).toBe(false);
    expect(showsSections(sectionsOf(narrative([subject("m", "Math")])))).toBe(true);
    const options = sectionOptions(sectionsOf(narrative([subject("m", "Math", { done: true }), subject("b", "Bahasa", { can_write: true })], summary())));
    expect(options.map((row) => row.hint)).toEqual(["Not Started", "Done", "Not Started"]);
    expect(sectionStatus({ key: "x", label: "X", own: true, done: false, started: true, writer: "" })).toMatchObject({ label: "In Progress", tone: "warning" });
    expect(sectionStatus({ key: "x", label: "X", own: false, done: true, started: true, writer: "" })).toMatchObject({ label: "Done", tone: "success" });
  });
});

describe("the levels and the words of a section", () => {
  it("shows the level chosen if it is there, else the lowest, and none without groups", () => {
    expect(pickLevel([2, 3], 3)).toBe(3);
    expect(pickLevel([2, 3], 1)).toBe(2);
    expect(pickLevel([3, 1], null)).toBe(1);
    expect(pickLevel([], 2)).toBeNull();
  });

  it("offers the words only to who writes a text for groups: the summary, or any subject of a period report", () => {
    expect(showsWords(SUMMARY_KEY, false, true)).toBe(true);
    expect(showsWords(SUMMARY_KEY, false, false)).toBe(false);
    expect(showsWords("math", false, true)).toBe(false);
    expect(showsWords("math", true, true)).toBe(true);
    expect(showsWords("math", true, false)).toBe(false);
  });
});

describe("the general learning focus of the summary", () => {
  it("is the focus of the summary draft, trimmed when sent, and needed before the summary is done", () => {
    const draft = draftOfSummary(summary({ focus_general: "  This month.  " }) as ClassNarrative["summary"] & object);
    expect(summaryRequestOf(draft, 2)).toMatchObject({ expected_version: 2, focus_general: "This month." });
    expect(summaryDoneProblemsOf({ ...draft, focus: "  " }, [])).toContain("NO_FOCUS");
    expect(summaryDoneProblemsOf(draft, [])).not.toContain("NO_FOCUS");
  });
});

describe("the name of a level at an objective", () => {
  it("uses the words of the subject's scale, and the general name without one", () => {
    expect([1, 2, 3].map((level) => levelName(ReportScale.EXPLORING, level))).toEqual(["Exploring", "Emerging", "Thriving"]);
    expect([1, 2, 3].map((level) => levelName(ReportScale.BEGINNER, level))).toEqual(["Beginner", "Developing", "Achieved"]);
    expect(levelName(null, 1)).toBe("Level 1 (Exploring or Beginner)");
  });
});

describe("the learning focus as one text", () => {
  it("reads the general paragraph first, then each subject that wrote one, trimmed", async () => {
    const { composeLearningFocus, readsAsOneText } = await import("#lib/utils/learning-focus.ts");
    expect(composeLearningFocus("  This month.  ", [{ name: "Mathematics", focus: "In Mathematics, circles." }, { name: "Art", focus: "  " }, { name: "Bahasa", focus: "In Bahasa Indonesia, words." }])).toEqual([
      { label: null, text: "This month." },
      { label: "Mathematics", text: "In Mathematics, circles." },
      { label: "Bahasa", text: "In Bahasa Indonesia, words." },
    ]);
    expect(composeLearningFocus("", [])).toEqual([]);
    expect(readsAsOneText(undefined)).toBe(false);
    expect(readsAsOneText(" ")).toBe(false);
    expect(readsAsOneText("This month.")).toBe(true);
  });

  it("adds the Preview section last, only for who sees every subject of a monthly narrative, with no status", () => {
    const all = sectionsOf({ ...narrative([subject("m", "Math")]), sees_all: true } as ClassNarrative);
    expect(all.map((row) => row.key)).toEqual([SUMMARY_KEY, "m", "preview"]);
    expect(sectionStatus(all[2]!)).toBeNull();
    expect(sectionOptions(all)[2]).toEqual({ value: "preview", label: "Preview" });
    expect(pickSection(all, null)).not.toBe("preview");
    expect(sectionsOf({ ...narrative([subject("m", "Math")]), sees_all: false } as ClassNarrative).map((row) => row.key)).toEqual([SUMMARY_KEY, "m"]);
    expect(sectionsOf({ ...narrative([subject("m", "Math")], null), sees_all: true } as ClassNarrative).map((row) => row.key)).toEqual(["m"]);
  });
});
