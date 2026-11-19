import { describe, expect, it } from "vitest";
import { MtssText, NavLabel } from "#lib/constants/copy.ts";
import { TeacherRole } from "#lib/constants/academic.ts";
import { MtssSortOrder, MtssView } from "#lib/constants/mtss.ts";
import { NAV_SECTIONS } from "#lib/constants/navigation.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { SortDirection } from "#lib/constants/ui.ts";
import { CLASS_COLUMNS, STUDENT_COLUMNS, durationLabel, mtssView, orderOf, teacherSearchTexts, teacherSortValue, TEACHER_COLUMNS } from "#lib/utils/mtss.ts";
import { visibleNavSections } from "#lib/utils/navigation.ts";

const READER = [Permission.USE, Permission.MTSS_READ];
const WRITER = [...READER, Permission.MTSS_WRITE];
const MANAGER = [...READER, Permission.MTSS_MANAGE];
const TODAY = "2026-11-16";

describe("what MTSS opens on", () => {
  it.each([
    [[Permission.USE], null],
    [[Permission.USE, Permission.MTSS_WRITE], null],
    [READER, MtssView.STUDENTS],
    [WRITER, MtssView.STUDENTS],
    [MANAGER, MtssView.CLASSES],
    [[...MANAGER, Permission.MTSS_WRITE], MtssView.CLASSES],
  ])("for %j", (permissions, view) => {
    expect(mtssView(permissions)).toBe(view);
  });

  it("puts MTSS in the menu for whoever may read it", () => {
    const labels = (permissions: string[]) => visibleNavSections(permissions, NAV_SECTIONS).flatMap((section) => section.items.map((item) => item.label));

    expect(labels([Permission.USE])).not.toContain(NavLabel.MTSS);
    expect(labels(READER)).toContain(NavLabel.MTSS);
    expect(labels(MANAGER)).toContain(NavLabel.MTSS);
  });
});

describe("the columns of the lists", () => {
  it("lists the students by name, NIS, grade, gender, status, SE teacher and duration, and sorts by NIS only", () => {
    expect(STUDENT_COLUMNS.map((column) => column.label)).toEqual(["Full Name", "NIS", "Grade", "Gender", "Status", "SE Teacher", "Duration"]);
    expect(STUDENT_COLUMNS.filter((column) => column.sortable).map((column) => column.label)).toEqual([MtssText.COLUMN_NIS]);
  });

  it("lists the classes by name, grade, students and homeroom", () => {
    expect(CLASS_COLUMNS.map((column) => column.label)).toEqual(["Class", "Grade", "Students", "Homeroom"]);
    expect(CLASS_COLUMNS.some((column) => column.sortable)).toBe(false);
  });
});

describe("the order a sort asks for", () => {
  it("is descending only when the sort is descending", () => {
    expect(orderOf(null)).toBe(MtssSortOrder.ASC);
    expect(orderOf({ key: "nis", direction: SortDirection.ASC })).toBe(MtssSortOrder.ASC);
    expect(orderOf({ key: "nis", direction: SortDirection.DESC })).toBe(MtssSortOrder.DESC);
  });
});

describe("how long a student has been in MTSS", () => {
  it.each([
    [null, ""],
    ["2026-11-16T01:00:00.000Z", "Today"],
    ["2026-11-15T01:00:00.000Z", "1 day"],
    ["2026-11-02T01:00:00.000Z", "14 days"],
    ["2026-10-17T01:00:00.000Z", "30 days".replace("30 days", "1 month")],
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
