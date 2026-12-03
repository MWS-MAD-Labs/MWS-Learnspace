import { describe, expect, it } from "bun:test";
import { NarrativeDoneProblem, NarrativePart } from "../constants/class-narrative";
import { doneProblems, type DoneInput } from "../service/class-narrative-done";

const ALL = [NarrativePart.ACCOMPLISHMENTS, NarrativePart.CLOSING];
const full = { accomplishments: "a", closing: "c" };
const input = (overrides: Partial<DoneInput> = {}): DoneInput => ({ focus: "Focus.", needsObjectives: true, objectives: 1, parts: ALL, groups: [{ is_rest: true, texts: full }], students: 2, named: 0, ...overrides });

describe("what a subject still needs before it is marked as done", () => {
  it("is complete with a focus, an objective, every student reached by a group and the words of every group", () => {
    expect(doneProblems(input())).toEqual([]);
    expect(doneProblems(input({ groups: [{ is_rest: false, texts: full }], named: 2 }))).toEqual([]);
  });

  it("names each thing that is missing", () => {
    expect(doneProblems(input({ focus: "  " }))).toEqual([NarrativeDoneProblem.NO_FOCUS]);
    expect(doneProblems(input({ objectives: 0 }))).toEqual([NarrativeDoneProblem.NO_OBJECTIVES]);
    expect(doneProblems(input({ needsObjectives: false, objectives: 0 }))).toEqual([]);
    expect(doneProblems(input({ groups: [] }))).toEqual([NarrativeDoneProblem.STUDENTS_LEFT_OUT]);
    expect(doneProblems(input({ groups: [{ is_rest: false, texts: full }], named: 1 }))).toEqual([NarrativeDoneProblem.STUDENTS_LEFT_OUT]);
    expect(doneProblems(input({ groups: [{ is_rest: true, texts: { accomplishments: "a" } }] }))).toEqual([NarrativeDoneProblem.TEXT_MISSING]);
  });
});
