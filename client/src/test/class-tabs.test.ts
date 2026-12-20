import { describe, expect, it } from "vitest";
import { ClassTabLabel } from "#lib/constants/copy.ts";
import { NarrativeKind } from "#lib/constants/class-narrative.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { AttendanceView, attendanceViewOf, attendanceViews, canUseAttendanceTab, visibleClassTabs } from "#lib/utils/class-tabs.ts";

const labels = (permissions: Permission[]) => visibleClassTabs(permissions, "c1").map((tab) => tab.label);

describe("class tabs", () => {
  it.each([
    ["a subject teacher without record rights", [Permission.USE]],
    ["an auditor", [Permission.USE, Permission.AUDIT_READ]],
  ])("hides Attendance for %s", (_who, permissions) => {
    expect(canUseAttendanceTab(permissions)).toBe(false);
    expect(labels(permissions)).toEqual([ClassTabLabel.OVERVIEW, ClassTabLabel.STUDENTS, ClassTabLabel.TEACHERS, ClassTabLabel.SUBJECTS]);
  });

  it("shows Attendance to a principal who only reads, with the recap alone", () => {
    const permissions = [Permission.USE, Permission.STUDENTS_READ_ALL, Permission.ATTENDANCE_READ, Permission.SCOPE_ORGANIZATION];
    expect(canUseAttendanceTab(permissions)).toBe(false);
    expect(labels(permissions)).toContain(ClassTabLabel.ATTENDANCE);
    expect(attendanceViews(permissions).map((view) => view.value)).toEqual([AttendanceView.RECAP]);
  });

  it("offers the day before the recap to whoever records, and keeps an address to a view the person has", () => {
    const views = attendanceViews([Permission.USE, Permission.ATTENDANCE_RECORD]);
    expect(views.map((view) => view.value)).toEqual([AttendanceView.DAY, AttendanceView.RECAP]);
    expect(attendanceViewOf(views, null)).toBe(AttendanceView.DAY);
    expect(attendanceViewOf(views, AttendanceView.RECAP)).toBe(AttendanceView.RECAP);
    expect(attendanceViewOf(attendanceViews([Permission.ATTENDANCE_READ]), AttendanceView.DAY)).toBe(AttendanceView.RECAP);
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

  it("shows Overview first, before Students, to everyone, and the reports last, with the narrative inside each, to whoever reads the reports", () => {
    expect(labels([Permission.USE, Permission.REPORT_READ])).toEqual([ClassTabLabel.OVERVIEW, ClassTabLabel.STUDENTS, ClassTabLabel.TEACHERS, ClassTabLabel.SUBJECTS, ClassTabLabel.MONTHLY_REPORT, ClassTabLabel.MID_SEMESTER, ClassTabLabel.SEMESTER]);
    expect(labels([Permission.USE, Permission.REPORT_WRITE])).not.toContain(ClassTabLabel.MONTHLY_REPORT);
    expect(labels([Permission.USE, Permission.REPORT_WRITE])).not.toContain(ClassTabLabel.MID_SEMESTER);
    expect(labels([Permission.USE, Permission.REPORT_READ])).not.toContain("Narrative");
    expect(visibleClassTabs([Permission.REPORT_READ], "abc").map((tab) => tab.href)).toEqual(["/classes/abc/overview", "/classes/abc", "/classes/abc/teachers", "/classes/abc/subjects", "/classes/abc/monthly-report", "/classes/abc/mid-semester", "/classes/abc/semester"]);
  });

  it("shows an unread dot only on the class report tab that has an unread handoff", () => {
    const tabs = visibleClassTabs([Permission.REPORT_READ], "abc", {
      [NarrativeKind.MONTHLY]: true,
      [NarrativeKind.MID_SEMESTER]: false,
      [NarrativeKind.SEMESTER]: true,
    });
    expect(tabs.filter((tab) => tab.dot).map((tab) => tab.label)).toEqual([ClassTabLabel.MONTHLY_REPORT, ClassTabLabel.SEMESTER]);
    expect(visibleClassTabs([Permission.REPORT_WRITE], "abc", {
      [NarrativeKind.MONTHLY]: true,
      [NarrativeKind.MID_SEMESTER]: true,
      [NarrativeKind.SEMESTER]: true,
    }).some((tab) => tab.dot)).toBe(false);
  });

  it("hides Interventions from someone without MTSS read", () => {
    expect(labels([Permission.USE, Permission.ATTENDANCE_RECORD])).not.toContain(ClassTabLabel.INTERVENTIONS);
  });

  it("points every tab at its own class", () => {
    expect(visibleClassTabs([Permission.ATTENDANCE_RECORD], "abc").map((tab) => tab.href)).toEqual(["/classes/abc/overview", "/classes/abc", "/classes/abc/teachers", "/classes/abc/subjects", "/classes/abc/attendance"]);
  });
});
