import { describe, expect, it } from "vitest";
import { Permission } from "#lib/constants/permissions.ts";
import {
  INCOMPLETE_CLASSES_SHOWN,
  summarizeOverview,
  showsAttendanceDashboard,
} from "#lib/utils/dashboard.ts";
import { attendanceOverview, overviewClass, overviewTotals } from "./attendance-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";

describe("showsAttendanceDashboard", () => {
  it("hides attendance from users without an attendance permission", () => {
    expect(showsAttendanceDashboard(validMe({ permissions: [Permission.USE, Permission.OBSERVATION_MANAGE] }))).toBe(false);
    expect(showsAttendanceDashboard(validMe({ permissions: [Permission.USE, Permission.AUDIT_READ] }))).toBe(false);
  });

  it("shows attendance to users with any attendance permission", () => {
    expect(showsAttendanceDashboard(validMe({ permissions: [Permission.USE, Permission.ATTENDANCE_READ] }))).toBe(true);
    expect(showsAttendanceDashboard(validMe({ permissions: [Permission.USE, Permission.ATTENDANCE_APPROVE] }))).toBe(true);
  });
});

describe("summarizeOverview", () => {
  const row = (name: string, students: number, notRecorded: number, id = name) =>
    overviewClass({
      class: { id: `7c1e0000-0000-4000-8000-0000000000${id.length}${id.charCodeAt(0)}`, name, grade_name: "Grade 1" },
      student_count: students,
      totals: overviewTotals({ PRESENT: students - notRecorded, NOT_RECORDED: notRecorded }),
      attendance_rate: notRecorded === students ? null : 100,
    });

  it("counts the classes that are complete out of the classes that have students", () => {
    const summary = summarizeOverview(attendanceOverview([row("A", 3, 0), row("B", 3, 2), row("C", 0, 0)]));

    expect([summary.classesComplete, summary.classesTotal]).toEqual([1, 2]);
  });

  it("lists incomplete classes, the most left first and then by name, and leaves out a class without students", () => {
    const summary = summarizeOverview(attendanceOverview([row("B", 4, 1), row("A", 4, 1), row("C", 4, 3), row("D", 0, 0)]));

    expect(summary.incomplete.map((klass) => klass.name)).toEqual(["C", "A", "B"]);
    expect(summary.hidden).toBe(0);
  });

  it("shows only so many and counts the rest", () => {
    const many = Array.from({ length: INCOMPLETE_CLASSES_SHOWN + 3 }, (_, index) => row(`Class ${String(index).padStart(2, "0")}`, 5, 1 + (index % 4)));

    const summary = summarizeOverview(attendanceOverview(many));

    expect(summary.incomplete).toHaveLength(INCOMPLETE_CLASSES_SHOWN);
    expect(summary.hidden).toBe(3);
  });

  it("has nothing left when every class is complete", () => {
    const summary = summarizeOverview(attendanceOverview([row("A", 3, 0), row("B", 2, 0)]));

    expect(summary.incomplete).toEqual([]);
    expect(summary.notRecorded).toBe(0);
  });

  it("works out the coverage from what was recorded and what was expected", () => {
    const summary = summarizeOverview(attendanceOverview([row("A", 4, 1), row("B", 4, 3)]));

    expect(summary.coverage).toBe(50);
    expect(summary.notRecorded).toBe(4);
  });

  it("has no coverage when nothing was expected", () => {
    expect(summarizeOverview(attendanceOverview([row("A", 0, 0)])).coverage).toBeNull();
  });
});
