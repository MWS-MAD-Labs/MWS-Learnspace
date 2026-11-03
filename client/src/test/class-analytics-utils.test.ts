import { describe, expect, it } from "vitest";
import { ClassAnalyticsColumn, analyticsSortValue, analyticsTotals, joinClassAnalytics } from "#lib/utils/class-analytics.ts";
import { toClassTableRow } from "#lib/utils/academic.ts";
import { CLASS_ID, OTHER_CLASS_ID, validClass } from "./academic-fixtures.ts";
import { attendanceOverview, overviewClass, overviewTotals } from "./attendance-fixtures.ts";

const classes = [
  toClassTableRow(validClass(), "2026/2027"),
  toClassTableRow(validClass({ id: OTHER_CLASS_ID, name: "Loose", unit: null }), "2026/2027"),
];

describe("class analytics", () => {
  it("joins classes and keeps missing overview rows", () => {
    const rows = joinClassAnalytics(
      classes,
      attendanceOverview([
        overviewClass({ class: { id: CLASS_ID, name: "Grade 1 Alpha", grade_name: "Grade 1" }, totals: overviewTotals({ PRESENT: 2, NOT_RECORDED: 1 }), attendance_rate: 100 }),
      ]),
    );

    expect(rows[0]).toMatchObject({ name: "Grade 1 Alpha", students: 3, rate: 100 });
    expect(rows[1]).toMatchObject({ name: "Loose", unit: null, students: 0, rate: null });
  });

  it("totals only recorded statuses in the rate denominator", () => {
    const rows = joinClassAnalytics(
      classes,
      attendanceOverview([
        overviewClass({ class: { id: CLASS_ID, name: "A", grade_name: "Grade 1" }, totals: overviewTotals({ PRESENT: 2, LATE: 1, SICK: 1, NOT_RECORDED: 6 }) }),
        overviewClass({ class: { id: OTHER_CLASS_ID, name: "B", grade_name: "Grade 1" }, totals: overviewTotals({ UNEXCUSED_ABSENCE: 2, NOT_RECORDED: 4 }) }),
      ]),
    );

    expect(analyticsTotals(rows)).toMatchObject({
      summary: { counts: { PRESENT: 2, LATE: 1, SICK: 1, UNEXCUSED_ABSENCE: 2 }, notRecorded: 10 },
      rate: 50,
    });
  });

  it("sorts a missing rate last through an empty value", () => {
    const row = joinClassAnalytics(classes, attendanceOverview([]))[0]!;
    expect(analyticsSortValue(row, ClassAnalyticsColumn.RATE)).toBe("");
  });
});
