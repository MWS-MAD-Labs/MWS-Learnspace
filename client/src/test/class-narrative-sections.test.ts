import { describe, expect, it } from "vitest";
import { PHOTOS_KEY, SUMMARY_KEY, SUMMARY_LEVELS_KEY } from "#lib/constants/class-narrative.ts";
import { isSummaryKey, levelKey, levelOfSummaryKey, sectionUnit, subjectPagesOf, readsOnly, reviewBeside, summaryLevelRows, neighbours, nextPart, pickLevel, pickSection, previewText, sectionOptions, sectionStatus, sectionsOf, showsExcellence, showsSections, summaryLevelKey, summaryPagesOf, visibleSections } from "#lib/utils/class-narrative-sections.ts";
import { draftOfSummary, levelName, summaryDoneProblemsOf, summaryRequestOf } from "#lib/utils/class-narrative.ts";
import type { ClassNarrative } from "#lib/validation/class-narrative.ts";

const subject = (id: string, name: string, over: Record<string, unknown> = {}) => ({ subject_id: id, subject_name: name, homeroom_held: false, writers: [], focus: "", objectives: [], objective_levels: {}, version: 0, done: false, can_reopen: false, has_writer: true, can_write: false, groups: [], ...over });
const summary = (over: Record<string, unknown> = {}) => ({ version: 0, focus_general: "", done: false, can_reopen: false, has_writer: true, writers: [], can_write: false, groups: [], ...over });
const narrative = (subjects: unknown[], withSummary: unknown = summary()) => ({ summary: withSummary, status: null, version: 0, scale: ["Exploring", "Emerging", "Thriving"], subjects, events: [], can_decide: false, review: { phases: [], phase: null }, delivery: null }) as unknown as ClassNarrative;

describe("the sections of the narrative page", () => {
  it("lists one Levels section and keeps old level links working", () => {
    const rows = sectionsOf(narrative([], summary({ focus_done: true, levels_done: false, can_write: true })));
    expect(rows.map(({ key, label, done }) => ({ key, label, done }))).toEqual([
      { key: SUMMARY_KEY, label: "Learning Focus", done: true },
      { key: SUMMARY_LEVELS_KEY, label: "Levels", done: false },
    ]);
    expect(pickSection(rows, summaryLevelKey(3))).toBe(SUMMARY_LEVELS_KEY);
  });

  it("keeps the review beside the Photos section, as beside the others", () => {
    expect(reviewBeside(narrative([subject("m", "Math")]) as unknown as ClassNarrative, PHOTOS_KEY)).toBe(true);
  });

  it("lists the homeroom summary first, then the subjects, and none for a period narrative's missing summary", () => {
    expect(sectionsOf(narrative([subject("m", "Math"), subject("b", "Bahasa")], summary({ can_write: true }))).map((row) => row.key)).toEqual([SUMMARY_KEY, summaryLevelKey(3), summaryLevelKey(2), summaryLevelKey(1), "m", "b"]);
    // Who only reads the summary sees no level page without words.
    expect(sectionsOf(narrative([subject("m", "Math")])).map((row) => row.key)).toEqual([SUMMARY_KEY, "m"]);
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
    const options = sectionOptions(sectionsOf(narrative([subject("m", "Math", { done: true }), subject("b", "Bahasa", { can_write: true })], summary({ can_write: true }))));
    expect(options.map((row) => row.hint)).toEqual(["Not Started", "Not Started", "Not Started", "Not Started", "Done", "Not Started"]);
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
});

describe("the pages of the homeroom summary", () => {
  const ANA = { id: "a", full_name: "Ana Lestari" };
  const BUDI = { id: "b", full_name: "Budi Santoso" };
  const CITRA = { id: "c", full_name: "Citra Ayu" };
  const texts = (highlights = "") => ({ highlights, growth: "", goals: "", classroom: "", parental: "", positive: "" });

  it("is the learning focus first, then every level from the highest, each with how many students it holds, then the subjects", () => {
    const draft = { focus: "In Mathematics, we counted.", objectives: [], groups: [{ level: 1, is_rest: true, student_ids: [], texts: texts() }, { level: 3, is_rest: false, student_ids: ["a"], texts: texts("#N led.") }] };
    const pages = summaryPagesOf(draft as never, [ANA, BUDI, CITRA]);
    const rows = sectionsOf(narrative([subject("m", "Mathematics")], summary({ can_write: true })), pages);
    expect(rows.map((row) => row.key)).toEqual([SUMMARY_KEY, summaryLevelKey(3), summaryLevelKey(2), summaryLevelKey(1), "m"]);
    expect(rows.map((row) => [row.started, row.count])).toEqual([[true, undefined], [true, 1], [false, 0], [false, 2], [false, undefined]]);
    expect(rows.slice(0, 4).every((row) => row.group === "Homeroom Summary" && row.own)).toBe(true);
    // A level opened by its key, a key that is not one of its pages is not the summary.
    expect([levelOfSummaryKey(summaryLevelKey(2)), levelOfSummaryKey(SUMMARY_KEY), levelOfSummaryKey("summary:x")]).toEqual([2, null, null]);
    expect([isSummaryKey(SUMMARY_KEY), isSummaryKey(summaryLevelKey(1)), isSummaryKey("m")]).toEqual([true, true, false]);
    // Without a summary there are only the subjects.
    expect(sectionsOf(narrative([subject("m", "Mathematics")], null), pages).map((row) => row.key)).toEqual(["m"]);
  });

  it("reads a text for one student, and steps through the parts", () => {
    expect(previewText("#N led the plan. #N smiled.", "Ana")).toBe("Ana led the plan. Ana smiled.");
    expect([nextPart(["a", "b"], "a"), nextPart(["a", "b"], "b")]).toEqual(["b", null]);
  });
});

describe("who reads a section", () => {
  it("is who neither writes it nor may reopen it; the review stands beside every section, the level pages of a semester subject too", () => {
    expect([readsOnly({ can_write: false, can_reopen: false }), readsOnly({ can_write: true, can_reopen: false }), readsOnly({ can_write: false, can_reopen: true })]).toEqual([true, false, false]);
    const read = narrative([subject("m", "Math"), subject("b", "Bahasa", { can_write: true })]);
    expect([reviewBeside(read, SUMMARY_KEY), reviewBeside(read, summaryLevelKey(2)), reviewBeside(read, "m"), reviewBeside(read, "b"), reviewBeside(read, "b:4")]).toEqual([true, true, true, true, true]);
    expect(reviewBeside(narrative([], summary({ can_write: true })), SUMMARY_KEY)).toBe(true);
    expect(reviewBeside(narrative([], null), SUMMARY_KEY)).toBe(false);
  });

  it("reads the levels of the summary from the highest, with their students and how many parts are written", () => {
    const text = (filled: number) => Object.fromEntries(["highlights", "areas_of_growth", "closing"].map((part, index) => [part, index < filled ? "Words." : ""]));
    const draft = { focus: "", objectives: [], groups: [{ level: 1, is_rest: true, student_ids: [], texts: text(0) }, { level: 3, is_rest: false, student_ids: ["a"], texts: text(3) }] };
    const rows = summaryLevelRows(draft as never, [{ id: "a", full_name: "Ana" }, { id: "b", full_name: "Budi" }], ["highlights", "areas_of_growth", "closing"] as never);
    expect(rows).toEqual([{ level: 3, count: 1, written: 3, total: 3 }, { level: 1, count: 1, written: 0, total: 3 }]);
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
    expect([1, 2, 3].map((level) => levelName(["Exploring", "Emerging", "Thriving"], level))).toEqual(["Exploring", "Emerging", "Thriving"]);
    expect([1, 2, 3].map((level) => levelName(["Beginner", "Developing", "Achieved"], level))).toEqual(["Beginner", "Developing", "Achieved"]);
    expect(levelName([], 1)).toBe("Level 1 (Exploring or Beginner)");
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

  it("has no Preview section: the learning focus of a month is the one text of the summary", () => {
    const all = sectionsOf({ ...narrative([subject("m", "Math")], summary({ can_write: true })), sees_all: true } as ClassNarrative);
    expect(all.map((row) => row.key)).toEqual([SUMMARY_KEY, summaryLevelKey(3), summaryLevelKey(2), summaryLevelKey(1), "m"]);
  });
});

describe("the text of a summary as it is read", async () => {
  const { tokenPieces, paragraphsOf, unitStatus } = await import("#lib/utils/class-narrative-sections.ts");
  const { BadgeTone } = await import("#lib/constants/ui.ts");

  it("marks the words that change for each student, splits paragraphs at blank lines, and says Done or Writing", () => {
    expect(tokenPieces("#N and {nick_name} went with {subject_teacher:Math}. {unknown} stays.")).toEqual([
      { text: "Nickname", token: "#N" },
      { text: " and " },
      { text: "Nickname", token: "{nick_name}" },
      { text: " went with " },
      { text: "Math", token: "{subject_teacher:Math}" },
      { text: ". {unknown} stays." },
    ]);
    expect(paragraphsOf("One.\n\n  Two.\n \nThree.")).toEqual(["One.", "Two.", "Three."]);
    expect(unitStatus({ done: true })).toEqual({ label: "Done", tone: BadgeTone.SUCCESS });
    expect(unitStatus({ done: false }).label).toBe("Writing");
  });
});

describe("the page of Student Edits among the sections", async () => {
  const { sectionsOf, sectionStatus, pickSection } = await import("#lib/utils/class-narrative-sections.ts");
  const { EDITS_KEY } = await import("#lib/constants/class-narrative.ts");

  it("comes last under For One Student with its count and no status, and is never the page opened first", () => {
    const narrative = { summary: null, events: [], subjects: [{ subject_id: "m", subject_name: "Math", can_write: false, can_reopen: false, done: true, version: 1, writers: [] }] } as never;
    const sections = sectionsOf(narrative, undefined, 2);
    const last = sections.at(-1)!;
    expect([last.key, last.label, last.group, last.count]).toEqual([EDITS_KEY, "Student Edits", "For One Student", 2]);
    expect(sectionStatus(last).label).toBe("");
    expect(pickSection(sections, null)).toBe("m");
    expect(sectionsOf(narrative).some((row) => row.key === EDITS_KEY)).toBe(false);
  });
});

describe("the pages of a Mid Semester or Semester subject", () => {
  const period = (overrides: object = {}) => ({ ...narrative([subject("m", "Math", { can_write: true, ...overrides })], null), scale: ["Exploring", "Emerging", "Thriving", "Bridging Over"] }) as unknown as ClassNarrative;
  const pages = { m: { focus: "Counting.", levels: [{ level: 4, count: 2, started: true }] } };

  it("is the Subject Summary, then every level of the scale of the unit from the highest, under the name of the subject", () => {
    const rows = sectionsOf(period(), undefined, undefined, pages);
    expect(rows.map((row) => [row.key, row.label, row.group, row.hint ?? ""])).toEqual([
      ["m", "Subject Summary", "Math", ""],
      ["m:4", "Bridging Over", "Math", "Bridging Over"],
      ["m:3", "Thriving", "Math", "Thriving"],
      ["m:2", "Emerging", "Math", "Emerging"],
      ["m:1", "Exploring", "Math", "Exploring"],
    ]);
    expect(rows.find((row) => row.key === "m:4")).toMatchObject({ count: 2, started: true });
  });

  it("shows who reads it only the levels with words", () => {
    expect(sectionsOf(period({ can_write: false }), undefined, undefined, pages).map((row) => row.key)).toEqual(["m", "m:4"]);
  });

  it("names the subject and the level of a page", () => {
    expect(levelKey("m", 4)).toBe("m:4");
    expect(sectionUnit("m:4")).toEqual({ unit: "m", level: 4 });
    expect(sectionUnit("m")).toEqual({ unit: "m", level: null });
    expect(Object.keys(subjectPagesOf(period(), () => ({ focus: "", objectives: [], groups: [] }), []))).toEqual(["m"]);
  });
  it("lists the levels only while the subject is opened or one of them is the page open, and steps through them all", () => {
    const rows = sectionsOf(period(), undefined, undefined, pages);
    expect(rows[0]).toMatchObject({ key: "m", children: 4 });
    expect(rows[1]).toMatchObject({ parent: "m" });
    expect(visibleSections(rows, new Set(), "m").map((row) => row.key)).toEqual(["m"]);
    expect(visibleSections(rows, new Set(["m"]), "m")).toHaveLength(5);
    expect(visibleSections(rows, new Set(), "m:2")).toHaveLength(5);
    expect(neighbours(rows, "m")).toEqual({ previous: null, next: "m:4" });
  });

  it("keeps the Excellence group after the subjects for who may add an event, and for others only once there is one", () => {
    const event = { id: "e1", title: "Book Week", text: "", done: false, can_write: true, can_reopen: false };
    expect(showsExcellence({ ...period(), can_add_event: true })).toBe(true);
    expect(showsExcellence({ ...period(), can_add_event: false })).toBe(false);
    expect(showsExcellence({ ...period(), can_add_event: false, events: [event] } as never)).toBe(true);
    const rows = sectionsOf({ ...period(), events: [event] } as never, undefined, 0, pages);
    expect(rows.map((row) => row.group)).toEqual(["Math", "Math", "Math", "Math", "Math", "Excellence", "For One Student"]);
  });
});
