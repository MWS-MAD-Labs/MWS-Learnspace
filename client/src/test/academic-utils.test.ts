import { describe, expect, it } from "vitest";
import { TeacherRole } from "#lib/constants/academic.ts";
import { ClassText, TeacherRoleText } from "#lib/constants/copy.ts";
import { Permission } from "#lib/constants/permissions.ts";
import {
  canSeeAllClasses,
  classMeta,
  groupAssignmentsByClass,
  groupClassesByUnit,
} from "#lib/utils/academic.ts";
import { GRADE, OTHER_CLASS_ID, UNIT, validAssignment, validClass } from "./academic-fixtures.ts";

const otherClass = { id: OTHER_CLASS_ID, name: "Grade 1 Beta", unit: UNIT, grade: GRADE };

describe("groupAssignmentsByClass", () => {
  it("merges every role and subject of one class into one card", () => {
    const groups = groupAssignmentsByClass([
      validAssignment({ role: TeacherRole.HOMEROOM, subject: null }),
      validAssignment(),
      validAssignment({ subject: { id: "a7b80000-0000-4000-8000-000000000002", name: "Science" } }),
      validAssignment({ class: otherClass }),
    ]);

    expect(groups.map((group) => [group.class.name, group.duties])).toEqual([
      ["Grade 1 Alpha", [TeacherRoleText.HOMEROOM, "Mathematics", "Science"]],
      ["Grade 1 Beta", ["Mathematics"]],
    ]);
  });

  it("shows the role for a subject teacher without a subject", () => {
    expect(groupAssignmentsByClass([validAssignment({ subject: null })])[0]!.duties).toEqual([TeacherRoleText.SUBJECT_TEACHER]);
  });

  it("does not repeat a duty", () => {
    expect(groupAssignmentsByClass([validAssignment(), validAssignment()])[0]!.duties).toEqual(["Mathematics"]);
  });
});

describe("groupClassesByUnit", () => {
  it("groups by unit in the server's order, with classes without a unit last", () => {
    const groups = groupClassesByUnit([
      validClass(),
      validClass({ id: OTHER_CLASS_ID, name: "Grade 1 Beta" }),
      validClass({ id: "7c1e0000-0000-4000-8000-000000000003", name: "Loose", unit: null }),
    ]);

    expect(groups.map((group) => [group.unit, group.classes.map((klass) => klass.name)])).toEqual([
      ["Elementary", ["Grade 1 Alpha", "Grade 1 Beta"]],
      [null, ["Loose"]],
    ]);
  });
});

describe("labels", () => {
  it("joins unit and grade", () => {
    expect(classMeta(validClass())).toBe(`Elementary${ClassText.META_SEPARATOR}Grade 1`);
    expect(classMeta(validClass({ unit: null }))).toBe("Grade 1");
  });

});

describe("canSeeAllClasses", () => {
  it("needs the read-all permission", () => {
    expect(canSeeAllClasses([Permission.USE])).toBe(false);
    expect(canSeeAllClasses([Permission.USE, Permission.ATTENDANCE_RECORD])).toBe(false);
  });

  it.each([Permission.STUDENTS_READ_ALL, Permission.ATTENDANCE_READ, Permission.ATTENDANCE_MANAGE])("is met by %s", (permission) => {
    expect(canSeeAllClasses([Permission.USE, permission])).toBe(true);
  });
});
