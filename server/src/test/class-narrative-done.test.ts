import { describe, expect, it } from "bun:test";
import { NarrativeDoneProblem, NarrativePart } from "../constants/class-narrative";
import { doneProblems, summaryProblems, type DoneInput } from "../service/class-narrative-done";

const ALL = [NarrativePart.ACCOMPLISHMENTS, NarrativePart.CLOSING];
const full = { accomplishments: "a", closing: "c" };
const period = (overrides: Partial<DoneInput> = {}): DoneInput => ({ monthly: false, focus: "Focus.", objectives: 0, unleveled: 0, parts: ALL, groups: [{ is_rest: true, texts: full }], students: 2, named: 0, scale: 3, ...overrides });
const monthly = (overrides: Partial<DoneInput> = {}): DoneInput => ({ monthly: true, focus: "Focus.", objectives: 2, unleveled: 0, parts: [], groups: [], students: 2, named: 0, scale: 3, ...overrides });

describe("what a monthly subject still needs before it is marked as done", () => {
  it("is complete with a focus, an objective and a level (or not assessed) for every student at every objective", () => {
    expect(doneProblems(monthly())).toEqual([]);
  });

  it("names each thing that is missing", () => {
    // A month has no focus for each subject: the homeroom summary writes it.
    expect(doneProblems(monthly({ focus: "  " }))).toEqual([]);
    expect(doneProblems(monthly({ objectives: 0 }))).toEqual([NarrativeDoneProblem.NO_OBJECTIVES]);
    expect(doneProblems(monthly({ unleveled: 3 }))).toEqual([NarrativeDoneProblem.LEVELS_MISSING]);
  });
});

describe("what a Mid Semester or Semester subject, and the homeroom summary, still need", () => {
  it("is complete with a focus, every student reached by a group and the words of every group", () => {
    expect(doneProblems(period())).toEqual([]);
    expect(doneProblems(period({ groups: [{ is_rest: false, texts: full }], named: 2 }))).toEqual([]);
  });

  it("names each thing that is missing", () => {
    expect(doneProblems(period({ focus: "  " }))).toEqual([NarrativeDoneProblem.NO_FOCUS]);
    expect(doneProblems(period({ groups: [] }))).toEqual([NarrativeDoneProblem.STUDENTS_LEFT_OUT]);
    expect(doneProblems(period({ groups: [{ is_rest: false, texts: full }], named: 1 }))).toEqual([NarrativeDoneProblem.STUDENTS_LEFT_OUT]);
    expect(doneProblems(period({ groups: [{ is_rest: true, texts: { accomplishments: "a" } }] }))).toEqual([NarrativeDoneProblem.TEXT_MISSING]);
    expect(summaryProblems({ focus_general: "F.", parts: ALL, levels: [1, 2, 3], groups: [{ is_rest: true, texts: { closing: "c" } }, { is_rest: false, texts: full }, { is_rest: false, texts: full }], students: 2, named: 0, scale: 3 })).toEqual([NarrativeDoneProblem.TEXT_MISSING]);
    expect(summaryProblems({ focus_general: "  ", parts: ALL, levels: [1, 2, 3], groups: [{ is_rest: true, texts: full }, { is_rest: false, texts: full }, { is_rest: false, texts: full }], students: 2, named: 0, scale: 3 })).toEqual([NarrativeDoneProblem.NO_FOCUS]);
    expect(summaryProblems({ focus_general: "F.", parts: ALL, levels: [1, 2, 3], groups: [{ is_rest: true, texts: full }, { is_rest: false, texts: full }, { is_rest: false, texts: full }], students: 2, named: 0, scale: 3 })).toEqual([]);
    expect(summaryProblems({ focus_general: "F.", parts: ALL, levels: [1, 2, 3], groups: [{ is_rest: true, member_count: 0, texts: full }, { is_rest: false, member_count: 0, texts: {} }, { is_rest: false, member_count: 0, texts: {} }], students: 2, named: 0, scale: 3 })).toEqual([]);
    expect(summaryProblems({ focus_general: "F.", parts: ALL, levels: [2], groups: [{ is_rest: true, texts: full }], students: 2, named: 0, scale: 3 })).toContain(NarrativeDoneProblem.SUMMARY_LEVELS_MISSING);
  });
});

describe("the words between braces of a text", () => {
  it("lets a text use the words of the Insert Word list and the teacher of a subject of the class", () => {
    const texts = { accomplishments: "{nick_name} and #N, taught by {subject_teacher:math}.", closing: "{parents}" };
    expect(doneProblems(period({ groups: [{ is_rest: true, texts }], subjects: ["Math"] }))).toEqual([]);
  });

  it("stops a text with a word nothing fills: a misspelt word, or a subject the class does not have", () => {
    expect(doneProblems(period({ groups: [{ is_rest: true, texts: { ...full, closing: "Dear {fater}." } }] }))).toEqual([NarrativeDoneProblem.UNKNOWN_TOKEN]);
    expect(doneProblems(period({ groups: [{ is_rest: true, texts: { ...full, closing: "{subject_teacher:Art}" } }], subjects: ["Math"] }))).toEqual([NarrativeDoneProblem.UNKNOWN_TOKEN]);
    expect(summaryProblems({ focus_general: "F.", parts: ALL, levels: [1], groups: [{ is_rest: true, texts: { ...full, accomplishments: "{Student_Name}" } }], students: 2, named: 0, scale: 1 })).toEqual([NarrativeDoneProblem.UNKNOWN_TOKEN]);
  });
});

describe("the levels follow the scale of the unit", () => {
  const four = [{ is_rest: true, texts: full }, { is_rest: false, texts: full }, { is_rest: false, texts: full }, { is_rest: false, texts: full }];

  it("needs every level of a four-level scale in the summary", () => {
    expect(summaryProblems({ focus_general: "F.", parts: ALL, levels: [1, 2, 3], groups: four.slice(0, 3), students: 2, named: 0, scale: 4 })).toContain(NarrativeDoneProblem.SUMMARY_LEVELS_MISSING);
    expect(summaryProblems({ focus_general: "F.", parts: ALL, levels: [1, 2, 3, 4], groups: four, students: 2, named: 0, scale: 4 })).toEqual([]);
  });

  it("refuses a group at a level the scale no longer has", () => {
    expect(doneProblems(period({ groups: [{ level: 4, is_rest: true, texts: full }] }))).toEqual([NarrativeDoneProblem.LEVEL_NOT_IN_SCALE]);
    expect(doneProblems(period({ groups: [{ level: 4, is_rest: true, texts: full }], scale: 4 }))).toEqual([]);
  });
});

