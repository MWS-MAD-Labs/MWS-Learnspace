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
    expect(labels(permissions)).toEqual([ClassTabLabel.OVERVIEW, ClassTabLabel.STUDENTS, ClassTabLabel.TEACHERS, ClassTabLabel.SUBJECTS]);
  });

  it.each([
    ["a homeroom teacher", [Permission.USE, Permission.ATTENDANCE_RECORD]],
    ["an attendance admin, who corrects", [Permission.USE, Permission.ATTENDANCE_READ, Permission.ATTENDANCE_MANAGE]],
  ])("shows Attendance for %s, after Students and Teachers", (_who, permissions) => {
    expect(labels(permissions)).toEqual([ClassTabLabel.OVERVIEW, ClassTabLabel.STUDENTS, ClassTabLabel.TEACHERS, ClassTabLabel.SUBJECTS, ClassTabLabel.ATTENDANCE]);
  });

  it.each([
    ["an MTSS reader", [Permission.USE, Permission.MTSS_READ]],
    ["an MTSS writer", [Permission.USE, Permission.MTSS_READ, Permission.MTSS_WRITE]],
  ])("shows Interventions for %s, after Teachers", (_who, permissions) => {
    expect(labels(permissions)).toEqual([ClassTabLabel.OVERVIEW, ClassTabLabel.STUDENTS, ClassTabLabel.TEACHERS, ClassTabLabel.SUBJECTS, ClassTabLabel.INTERVENTIONS]);
  });

  it("shows Overview first, before Students, to everyone, and the reports last, Narrative first, to whoever reads the reports", () => {
    expect(labels([Permission.USE, Permission.REPORT_READ])).toEqual([ClassTabLabel.OVERVIEW, ClassTabLabel.STUDENTS, ClassTabLabel.TEACHERS, ClassTabLabel.SUBJECTS, ClassTabLabel.NARRATIVE, ClassTabLabel.MONTHLY_REPORT, ClassTabLabel.MID_SEMESTER, ClassTabLabel.SEMESTER]);
    expect(labels([Permission.USE, Permission.REPORT_WRITE])).not.toContain(ClassTabLabel.MONTHLY_REPORT);
    expect(labels([Permission.USE, Permission.REPORT_WRITE])).not.toContain(ClassTabLabel.MID_SEMESTER);
    expect(labels([Permission.USE, Permission.REPORT_WRITE])).not.toContain(ClassTabLabel.NARRATIVE);
    expect(visibleClassTabs([Permission.REPORT_READ], "abc").map((tab) => tab.href)).toEqual(["/classes/abc/overview", "/classes/abc", "/classes/abc/teachers", "/classes/abc/subjects", "/classes/abc/narrative", "/classes/abc/monthly-report", "/classes/abc/mid-semester", "/classes/abc/semester"]);
  });

  it("hides Interventions from someone without MTSS read", () => {
    expect(labels([Permission.USE, Permission.ATTENDANCE_RECORD])).not.toContain(ClassTabLabel.INTERVENTIONS);
  });

  it("points every tab at its own class", () => {
    expect(visibleClassTabs([Permission.ATTENDANCE_RECORD], "abc").map((tab) => tab.href)).toEqual(["/classes/abc/overview", "/classes/abc", "/classes/abc/teachers", "/classes/abc/subjects", "/classes/abc/attendance"]);
  });
});
