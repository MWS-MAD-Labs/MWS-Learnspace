import { describe, expect, it } from "vitest";
import { TeacherRole } from "#lib/constants/academic.ts";
import { RosterText } from "#lib/constants/copy.ts";
import { SortOrder } from "#lib/constants/roster.ts";
import { SortDirection } from "#lib/constants/ui.ts";
import { classSortValue, type ClassTableRow } from "#lib/utils/academic.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { TEACHER_COLUMNS, canSeeDuration, durationLabel, orderOf, rosterColumns, teacherSearchTexts, teacherSortValue } from "#lib/utils/roster.ts";

const TODAY = "2026-11-16";

describe("the columns of the student list", () => {
  it("lists name, NIS, grade, gender, status, SE teacher and duration, and sorts by NIS only", () => {
    const columns = rosterColumns(true);

    expect(columns.map((column) => column.label)).toEqual(["Full Name", "NIS", "Grade", "Gender", "Status", "SE Teacher", "Duration"]);
    expect(columns.filter((column) => column.sortable).map((column) => column.label)).toEqual([RosterText.COLUMN_NIS]);
  });

  it("leaves out Duration for someone who may not read MTSS", () => {
    expect(rosterColumns(false).map((column) => column.label)).toEqual(["Full Name", "NIS", "Grade", "Gender", "Status", "SE Teacher"]);
    // The student list has no column of actions: an intervention is started from the Interventions tab.
    expect(rosterColumns(true).map((column) => column.label)).not.toContain("Actions");
  });
});

describe("the order a sort asks for", () => {
  it("is descending only when the sort is descending", () => {
    expect(orderOf(null)).toBe(SortOrder.ASC);
    expect(orderOf({ key: "nis", direction: SortDirection.ASC })).toBe(SortOrder.ASC);
    expect(orderOf({ key: "nis", direction: SortDirection.DESC })).toBe(SortOrder.DESC);
  });
});

describe("how long a student has been in MTSS", () => {
  it.each([
    [null, ""],
    ["2026-11-16T01:00:00.000Z", "Today"],
    ["2026-11-15T01:00:00.000Z", "1 day"],
    ["2026-11-02T01:00:00.000Z", "14 days"],
    ["2026-10-17T01:00:00.000Z", "1 month"],
    ["2026-08-10T01:00:00.000Z", "3 months"],
    ["2025-11-16T01:00:00.000Z", "1 year"],
    ["2023-06-01T01:00:00.000Z", "3 years"],
    ["2026-12-01T01:00:00.000Z", "Today"],
  ])("opened %s is %s", (openSince, label) => {
    expect(durationLabel(openSince, TODAY)).toBe(label);
  });
});

describe("the teachers of a class in a table", () => {
  const teacher = (name: string, role: TeacherRole, subject: string | null = null) => ({ person_id: `p-${name}`, name, role, subject });

  it("has teacher, role and subject columns, all sortable", () => {
    expect(TEACHER_COLUMNS.map((column) => [column.label, column.sortable])).toEqual([["Teacher", true], ["Role", true], ["Subject", true]]);
  });

  it("sorts roles in the order homeroom, supporting homeroom, subject teacher, not by their letters", () => {
    const value = (role: TeacherRole) => teacherSortValue(teacher("A", role), "role");

    expect([value(TeacherRole.SUBJECT_TEACHER), value(TeacherRole.HOMEROOM), value(TeacherRole.SUPPORTING_HOMEROOM)].sort()).toEqual([
      value(TeacherRole.HOMEROOM),
      value(TeacherRole.SUPPORTING_HOMEROOM),
      value(TeacherRole.SUBJECT_TEACHER),
    ]);
  });

  it("sorts by name and by subject, and leaves the subject of a homeroom teacher empty", () => {
    expect(teacherSortValue(teacher("Budi", TeacherRole.HOMEROOM), "name")).toBe("Budi");
    expect(teacherSortValue(teacher("Rina", TeacherRole.SUBJECT_TEACHER, "English"), "subject")).toBe("English");
    expect(teacherSortValue(teacher("Wali", TeacherRole.HOMEROOM), "subject")).toBe("");
  });

  it("is searched by name, role label and subject", () => {
    expect(teacherSearchTexts(teacher("Rina", TeacherRole.SUBJECT_TEACHER, "English"))).toEqual(["Rina", "Subject Teacher", "English"]);
  });
});

describe("the sort values of the class list", () => {
  const row = (studentCount: number | null) => ({ studentCount }) as ClassTableRow;

  it("sorts classes by how many students they have as numbers, and the ones without a count last", () => {
    const values = [row(9), row(100), row(null), row(24)].map((entry) => classSortValue(entry, "students"));

    expect([...values].sort()).toEqual(["", "000009", "000024", "000100"]);
  });
});

describe("who sees how long a student has been in MTSS", () => {
  it.each([
    [[Permission.USE], false],
    [[Permission.USE, Permission.STUDENTS_READ_ALL], false],
    [[Permission.USE, Permission.MTSS_READ], true],
    [[Permission.USE, Permission.MTSS_READ, Permission.MTSS_MANAGE], true],
  ])("for %j", (permissions, seen) => {
    expect(canSeeDuration(permissions)).toBe(seen);
  });
});
