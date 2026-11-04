import { describe, expect, it } from "vitest";
import { AttendanceStatus } from "#lib/constants/attendance.ts";
import { dailyCompositionPoints, dailyRatePoints, summaryKpis } from "#lib/utils/dashboard-summary.ts";
import { attendanceOverview, overviewTotals } from "./attendance-fixtures.ts";

const days = [
  { date: "2026-10-29", totals: overviewTotals({ PRESENT: 6, LATE: 1, SICK: 1, NOT_RECORDED: 2 }), attendance_rate: 77.8 },
  { date: "2026-10-30", totals: overviewTotals({ NOT_RECORDED: 10 }), attendance_rate: null },
];

describe("dailyRatePoints", () => {
  it("keeps the server rate and counts the students it rests on, without those not recorded", () => {
    expect(dailyRatePoints(days)).toEqual([
      { date: "2026-10-29", rate: 77.8, recorded: 8 },
      { date: "2026-10-30", rate: null, recorded: 0 },
    ]);
  });
});

describe("dailyCompositionPoints", () => {
  it("gives the count of every status for each day, and leaves not recorded out", () => {
    const [first] = dailyCompositionPoints(days);

    expect(first).toEqual({
      date: "2026-10-29",
      counts: {
        [AttendanceStatus.PRESENT]: 6,
        [AttendanceStatus.LATE]: 1,
        [AttendanceStatus.SICK]: 1,
        [AttendanceStatus.EXCUSED_ABSENCE]: 0,
        [AttendanceStatus.UNEXCUSED_ABSENCE]: 0,
      },
    });
  });
});

describe("summaryKpis", () => {
  it("takes the rate of the server and works out coverage, students and what is missing", () => {
    const { summary } = attendanceOverview([], { summary: { student_count: 8, totals: overviewTotals({ PRESENT: 4, NOT_RECORDED: 4 }), attendance_rate: 100 } });

    expect(summaryKpis(summary, { classes: 2, students: 8, homeroom_teachers: 2, se_teachers: 1 })).toEqual({ rate: 100, coverage: 50, students: 8, notRecorded: 4, classes: 2, homeroomTeachers: 2, seTeachers: 1 });
  });

  it("has no coverage when nothing was expected, and keeps a missing rate", () => {
    const { summary } = attendanceOverview([], { summary: { student_count: 0, totals: overviewTotals({}), attendance_rate: null } });

    expect(summaryKpis(summary, { classes: 0, students: 0, homeroom_teachers: 0, se_teachers: 0 })).toEqual({ rate: null, coverage: null, students: 0, notRecorded: 0, classes: 0, homeroomTeachers: 0, seTeachers: 0 });
  });

  it("rounds coverage to one decimal", () => {
    const { summary } = attendanceOverview([], { summary: { student_count: 3, totals: overviewTotals({ PRESENT: 1, NOT_RECORDED: 2 }), attendance_rate: 100 } });

    expect(summaryKpis(summary, { classes: 1, students: 3, homeroom_teachers: 1, se_teachers: 0 }).coverage).toBe(33.3);
  });
});
