import { describe, expect, it } from "vitest";
import { ClassTabLabel } from "#lib/constants/copy.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { canUseAttendanceTab, visibleClassTabs } from "#lib/utils/class-tabs.ts";

const labels = (permissions: Permission[]) => visibleClassTabs(permissions, "c1").map((tab) => tab.label);

describe("class tabs", () => {
  it.each([
    ["a subject teacher without record rights", [Permission.USE]],
    ["a principal who only reads", [Permission.USE, Permission.STUDENTS_READ_ALL, Permission.ATTENDANCE_READ, Permission.SCOPE_ORGANIZATION]],
    ["an auditor", [Permission.USE, Permission.AUDIT_READ]],
  ])("hides Attendance for %s", (_who, permissions) => {
    expect(canUseAttendanceTab(permissions)).toBe(false);
    expect(labels(permissions)).toEqual([ClassTabLabel.STUDENTS, ClassTabLabel.TEACHERS, ClassTabLabel.RECAP]);
  });

  it.each([
    ["a homeroom teacher", [Permission.USE, Permission.ATTENDANCE_RECORD]],
    ["an attendance admin, who corrects", [Permission.USE, Permission.ATTENDANCE_READ, Permission.ATTENDANCE_MANAGE]],
  ])("shows Attendance for %s, after Students and Teachers, before Recap", (_who, permissions) => {
    expect(labels(permissions)).toEqual([ClassTabLabel.STUDENTS, ClassTabLabel.TEACHERS, ClassTabLabel.ATTENDANCE, ClassTabLabel.RECAP]);
  });

  it("points every tab at its own class", () => {
    expect(visibleClassTabs([Permission.ATTENDANCE_RECORD], "abc").map((tab) => tab.href)).toEqual(["/classes/abc", "/classes/abc/teachers", "/classes/abc/attendance", "/classes/abc/recap"]);
  });
});
