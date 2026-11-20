import { describe, expect, it } from "vitest";
import { TeacherRole } from "#lib/constants/academic.ts";
import { emptyFocusAreaForm, emptyRule, focusAreaBody, focusAreaChanged, focusAreaErrors, focusAreaFormFrom, hasFocusAreaErrors, ruleText, type FocusAreaForm } from "#lib/utils/mtss-catalog.ts";
import { catalogArea } from "./intervention-fixtures.ts";

const form = (over: Partial<FocusAreaForm> = {}): FocusAreaForm => ({ name: "Indonesian", is_universal: false, rules: [{ ...emptyRule(), subject_key: "bahasa indonesia" }], ...over });

describe("what is wrong with a focus area", () => {
  it("asks a name, and nothing else of an area without rules", () => {
    expect(hasFocusAreaErrors(focusAreaErrors(emptyFocusAreaForm()))).toBe(true);
    expect(focusAreaErrors(emptyFocusAreaForm()).name).toBeDefined();
    expect(hasFocusAreaErrors(focusAreaErrors({ ...emptyFocusAreaForm(), name: "Behavior" }))).toBe(false);
    expect(focusAreaErrors(form({ name: "   " })).name).toBeDefined();
    expect(focusAreaErrors(form({ name: "x".repeat(61) })).name).toBeDefined();
    expect(focusAreaErrors(form({ name: "x".repeat(60) })).name).toBeUndefined();
  });

  it("wants every rule to look at something", () => {
    const errors = focusAreaErrors(form({ rules: [{ ...emptyRule(), subject_key: "math" }, emptyRule(), { ...emptyRule(), role: TeacherRole.HOMEROOM }] }));

    expect(Object.keys(errors.rules)).toEqual(["1"]);
  });

  it("refuses the same rule twice, whatever the letters", () => {
    const errors = focusAreaErrors(form({ rules: [{ ...emptyRule(), job_position: "Teacher", role: TeacherRole.SUBJECT_TEACHER }, { ...emptyRule(), job_position: " teacher ", role: TeacherRole.SUBJECT_TEACHER }, { ...emptyRule(), job_position: "Teacher" }] }));

    expect(Object.keys(errors.rules)).toEqual(["1"]);
  });
});

describe("the request of a focus area", () => {
  it("sends a trimmed name and only what each rule looks at", () => {
    expect(focusAreaBody(form({ name: " Behavior ", is_universal: true, rules: [{ ...emptyRule(), role: TeacherRole.HOMEROOM }, { subject_key: "math", job_position: "Teacher", role: "" }] }))).toEqual({
      name: "Behavior",
      is_universal: true,
      rules: [{ role: "HOMEROOM" }, { subject_key: "math", job_position: "Teacher" }],
    });
  });

  it("opens an area as it is, and counts a change only when something differs", () => {
    const area = catalogArea();

    expect(focusAreaFormFrom(area)).toEqual({ name: "Indonesian", is_universal: false, rules: [{ subject_key: "bahasa indonesia", job_position: "", role: "" }] });
    expect(focusAreaChanged(focusAreaFormFrom(area), area)).toBe(false);
    expect(focusAreaChanged({ ...focusAreaFormFrom(area), name: " Indonesian " }, area)).toBe(false);
    expect(focusAreaChanged({ ...focusAreaFormFrom(area), name: "Bahasa" }, area)).toBe(true);
    expect(focusAreaChanged({ ...focusAreaFormFrom(area), is_universal: true }, area)).toBe(true);
    expect(focusAreaChanged({ ...focusAreaFormFrom(area), rules: [] }, area)).toBe(true);
  });
});

describe("one rule as a line", () => {
  it("names what it looks at, joined with and", () => {
    expect(ruleText({ subject: { key: "math", name: "Mathematics" }, job_position: "Teacher", role: TeacherRole.SUBJECT_TEACHER })).toBe("Subject Mathematics and Job Position Teacher and Role Subject Teacher");
    expect(ruleText({ subject: null, job_position: null, role: TeacherRole.HOMEROOM })).toBe("Role Homeroom");
  });
});
