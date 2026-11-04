import { describe, expect, it } from "vitest";
import { AttendanceStatus } from "#lib/constants/attendance.ts";
import { ClassText, DashboardText } from "#lib/constants/copy.ts";
import { TeacherRole } from "#lib/constants/academic.ts";
import {
  DashboardColumn,
  INCOMPLETE_CLASSES_SHOWN,
  dashboardCell,
  dashboardClasses,
  noSchoolReason,
  overviewCoverageTrend,
  percentText,
  summarizeDay,
  summarizeOverview,
} from "#lib/utils/dashboard.ts";
import { CLASS_ID, OTHER_CLASS_ID, validAssignment, validSupportedStudent } from "./academic-fixtures.ts";
import { attendanceDay, attendanceOverview, overviewClass, overviewTotals, record, recorded, zed } from "./attendance-fixtures.ts";

describe("dashboardClasses", () => {
  it("lists the classes the user teaches, with their duties", () => {
    const classes = dashboardClasses([validAssignment({ role: TeacherRole.HOMEROOM, subject: null })], []);

    expect(classes).toEqual([{ id: CLASS_ID, name: "Grade 1 Alpha", duties: ["Homeroom"] }]);
  });

  it("adds the classes of supported students as a Special Education duty", () => {
    const classes = dashboardClasses([], [validSupportedStudent({ class: { id: OTHER_CLASS_ID, name: "Grade 2 Beta" } })]);

    expect(classes).toEqual([{ id: OTHER_CLASS_ID, name: "Grade 2 Beta", duties: [DashboardText.SUPPORT_DUTY] }]);
  });

  it("lists a class once, with every duty, when the user teaches and supports there", () => {
    const classes = dashboardClasses(
      [validAssignment()],
      [validSupportedStudent(), validSupportedStudent({ id: "5d2c0000-0000-4000-8000-000000000010" })],
    );

    expect(classes).toHaveLength(1);
    expect(classes[0]!.duties).toEqual(["Mathematics", DashboardText.SUPPORT_DUTY]);
  });

  it("skips a supported student who has no class", () => {
    expect(dashboardClasses([], [validSupportedStudent({ class: null })])).toEqual([]);
  });

  it("sorts classes by name the way a person reads numbers", () => {
    const named = (id: string, name: string) => validAssignment({ class: { ...validAssignment().class, id, name } });
    const classes = dashboardClasses([named(OTHER_CLASS_ID, "Class 10"), named(CLASS_ID, "Class 2")], []);

    expect(classes.map((klass) => klass.name)).toEqual(["Class 2", "Class 10"]);
  });
});

describe("summarizeDay", () => {
  it("counts the students seen, the locked ones, and what the user can still fill in", () => {
    const summary = summarizeDay(attendanceDay([record(), zed({ can_edit: false }), recorded(AttendanceStatus.PRESENT, { student: { ...zed().student, id: "5d2c0000-0000-4000-8000-000000000003" } })]));

    expect(summary).toEqual({ students: 3, submitted: 1, remaining: 1, canRecord: true });
  });

  it("cannot record when everything the user may fill in is submitted, even for a manager who may correct", () => {
    const summary = summarizeDay(attendanceDay([recorded(AttendanceStatus.PRESENT, { can_edit: true })]));

    expect(summary).toEqual({ students: 1, submitted: 1, remaining: 0, canRecord: false });
  });

  it("cannot record a class that is view only", () => {
    expect(summarizeDay(attendanceDay([record({ can_edit: false })])).canRecord).toBe(false);
  });

  it("is empty for a class without students", () => {
    expect(summarizeDay(attendanceDay([]))).toEqual({ students: 0, submitted: 0, remaining: 0, canRecord: false });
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

describe("overviewCoverageTrend", () => {
  it("calculates recording coverage for each school day", () => {
    const overview = attendanceOverview([], {
      daily: [
        { date: "2026-10-29", totals: overviewTotals({ PRESENT: 6, NOT_RECORDED: 4 }), attendance_rate: 100 },
        { date: "2026-10-30", totals: overviewTotals({ PRESENT: 8, NOT_RECORDED: 2 }), attendance_rate: 100 },
      ],
    });

    expect(overviewCoverageTrend(overview)).toEqual([
      { date: "2026-10-29", rate: 60, recorded: 6 },
      { date: "2026-10-30", rate: 80, recorded: 8 },
    ]);
  });
});


describe("dashboardCell", () => {
  const klass = { id: CLASS_ID, name: "Grade 1 Alpha", duties: ["Homeroom", "Mathematics"], summary: { students: 4, submitted: 3, remaining: 1, canRecord: true } };

  it.each([
    [DashboardColumn.CLASS, "Grade 1 Alpha"],
    [DashboardColumn.DUTIES, "Homeroom, Mathematics"],
    [DashboardColumn.STUDENTS, "4"],
    [DashboardColumn.SUBMITTED, "3"],
    [DashboardColumn.REMAINING, "1"],
  ])("shows one value for %s", (key, expected) => {
    expect(dashboardCell(klass, key)).toBe(expected);
  });

  it("shows a dash for counts when the day did not load", () => {
    expect(dashboardCell({ ...klass, summary: null }, DashboardColumn.STUDENTS)).toBe(ClassText.EMPTY_VALUE);
  });
});

describe("noSchoolReason", () => {
  const holiday = (date: string) => (date === "2026-11-03" ? "Idul Fitri" : null);

  it("names a holiday", () => {
    expect(noSchoolReason("2026-11-03", holiday)).toBe(`${DashboardText.NO_SCHOOL_HOLIDAY} Idul Fitri.`);
  });

  it("says the weekend, and nothing for a school day", () => {
    expect(noSchoolReason("2026-11-01", holiday)).toBe(DashboardText.NO_SCHOOL_WEEKEND);
    expect(noSchoolReason("2026-11-02", holiday)).toBeNull();
  });
});

describe("percentText", () => {
  it("writes a percentage, or a dash for none", () => {
    expect(percentText(66.7)).toBe("66.7%");
    expect(percentText(null)).toBe(ClassText.EMPTY_VALUE);
  });
});
