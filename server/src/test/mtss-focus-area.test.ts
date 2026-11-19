import { describe, expect, it } from "bun:test";
import { TeacherRole } from "../generated/prisma/client";
import { keyOf, openToAssignments, ruleFits, type AssignmentFacts, type FocusAreaRule } from "../utils/mtss-focus-area";

const rule = (over: Partial<FocusAreaRule> = {}): FocusAreaRule => ({ subject_key: null, job_position_key: null, role: null, ...over });
const assignment = (over: Partial<AssignmentFacts> = {}): AssignmentFacts => ({ role: TeacherRole.SUBJECT_TEACHER, subject_key: "bahasa indonesia", job_position: "Teacher Bahasa Indonesia", ...over });

describe("which assignments a focus area rule fits", () => {
  it("writes a key without extra spaces and in lower case", () => {
    expect(keyOf("  Teacher   Bahasa  Indonesia ")).toBe("teacher bahasa indonesia");
  });

  it("fits a subject on its own, whatever the job position or role", () => {
    expect(ruleFits(rule({ subject_key: "bahasa indonesia" }), assignment())).toBe(true);
    expect(ruleFits(rule({ subject_key: "bahasa indonesia" }), assignment({ job_position: null, role: TeacherRole.HOMEROOM }))).toBe(true);
    expect(ruleFits(rule({ subject_key: "mathematics" }), assignment())).toBe(false);
    expect(ruleFits(rule({ subject_key: "mathematics" }), assignment({ subject_key: null }))).toBe(false);
  });

  it("fits a job position as Central writes it in any case, and not when the teacher has none", () => {
    expect(ruleFits(rule({ job_position_key: "teacher bahasa indonesia" }), assignment({ job_position: "TEACHER  Bahasa Indonesia" }))).toBe(true);
    expect(ruleFits(rule({ job_position_key: "teacher bahasa indonesia" }), assignment({ job_position: "Teacher English" }))).toBe(false);
    expect(ruleFits(rule({ job_position_key: "teacher bahasa indonesia" }), assignment({ job_position: null }))).toBe(false);
  });

  it("fits a role on its own", () => {
    expect(ruleFits(rule({ role: TeacherRole.HOMEROOM }), assignment({ role: TeacherRole.HOMEROOM }))).toBe(true);
    expect(ruleFits(rule({ role: TeacherRole.HOMEROOM }), assignment())).toBe(false);
  });

  it("needs every condition the rule has", () => {
    const both = rule({ subject_key: "bahasa indonesia", job_position_key: "teacher bahasa indonesia" });

    expect(ruleFits(both, assignment())).toBe(true);
    expect(ruleFits(both, assignment({ job_position: "Teacher English" }))).toBe(false);
    expect(ruleFits(both, assignment({ subject_key: "english" }))).toBe(false);
  });

  it("opens a focus area when any rule fits any assignment, and not without rules or assignments", () => {
    const rules = [rule({ subject_key: "mathematics" }), rule({ role: TeacherRole.HOMEROOM })];

    expect(openToAssignments(rules, [assignment(), assignment({ role: TeacherRole.HOMEROOM, subject_key: null })])).toBe(true);
    expect(openToAssignments(rules, [assignment()])).toBe(false);
    expect(openToAssignments([], [assignment()])).toBe(false);
    expect(openToAssignments(rules, [])).toBe(false);
  });
});
