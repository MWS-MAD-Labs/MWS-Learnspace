import { describe, expect, it } from "vitest";
import { AttendanceStatus } from "#lib/constants/attendance.ts";
import { AuditSummaryText, ChartText, ObservationSummaryText, SchoolSummaryText } from "#lib/constants/copy.ts";
import { BadgeTone } from "#lib/constants/ui.ts";
import { weekActivity } from "#lib/utils/audit-summary.ts";
import { summaryStats } from "#lib/utils/dashboard-summary.ts";
import { summaryNote, summaryRows } from "#lib/utils/observation-summary.ts";
import { breakdownRows, rateAxis, type DailyComposition } from "#lib/utils/recap-chart.ts";

const counts = (present: number, late = 0, sick = 0): Record<AttendanceStatus, number> => ({
  [AttendanceStatus.PRESENT]: present,
  [AttendanceStatus.LATE]: late,
  [AttendanceStatus.SICK]: sick,
  [AttendanceStatus.EXCUSED_ABSENCE]: 0,
  [AttendanceStatus.UNEXCUSED_ABSENCE]: 0,
});

describe("rateAxis", () => {
  it("starts a little under the lowest day", () => {
    expect(rateAxis([{ date: "2026-12-07", rate: 94.9, recorded: 1 }, { date: "2026-12-08", rate: 96.8, recorded: 1 }])).toEqual({ low: 92, ticks: [92, 96, 100] });
  });

  it("keeps the whole scale when nothing is rated, and keeps at least six points of scale", () => {
    expect(rateAxis([{ date: "2026-12-07", rate: null, recorded: 0 }]).ticks).toEqual([0, 50, 100]);
    expect(rateAxis([{ date: "2026-12-07", rate: 100, recorded: 1 }]).low).toBe(94);
  });
});

describe("breakdownRows", () => {
  it("gives one row per day with the share of each status and the rate", () => {
    const [row] = breakdownRows([{ date: "2026-12-07", counts: counts(8, 1, 1) }]);
    expect(row!.label).toBe("Mon 7");
    expect(row!.shares[AttendanceStatus.PRESENT]).toBe(80);
    expect(row!.rate).toBe(90);
  });

  it("keeps the rate of the day the server gave, so the bar and the line agree", () => {
    const [row] = breakdownRows([{ date: "2026-12-07", counts: counts(8, 1, 1) }], [{ date: "2026-12-07", rate: 94.9, recorded: 10 }]);
    expect(row!.rate).toBe(94.9);
  });

  it("reads a long period per week", () => {
    const days: DailyComposition[] = ["2026-11-30", "2026-12-01", "2026-12-07", "2026-12-08"].map((date) => ({ date, counts: counts(1) }));
    const rows = breakdownRows(days, [], 2);
    expect(rows.map((row) => row.label)).toEqual([`${ChartText.WEEK_OF} 30 Nov`, `${ChartText.WEEK_OF} 7 Dec`]);
  });
});

describe("summaryStats", () => {
  const kpis = { rate: 95.8, coverage: 97.1, students: 412, notRecorded: 18, classes: 24, homeroomTeachers: 26, seTeachers: 6 };

  it("gives four figures, with the classes not complete and the scope behind them", () => {
    expect(summaryStats(kpis, 2)).toEqual([
      { label: SchoolSummaryText.ATTENDANCE_RATE, value: "95.8%" },
      { label: SchoolSummaryText.RECORDING_COVERAGE, value: "97.1%", change: `2 ${SchoolSummaryText.CLASSES_INCOMPLETE}` },
      { label: SchoolSummaryText.NOT_RECORDED, value: "18" },
      { label: SchoolSummaryText.STUDENTS, value: "412", change: "24 classes · 26 homeroom · 6 SE teachers" },
    ]);
  });

  it("says nothing under coverage when every class is complete, and leaves out unknown staffing", () => {
    const stats = summaryStats({ ...kpis, classes: 1, homeroomTeachers: null, seTeachers: null }, 0);
    expect(stats[1]!.change).toBeUndefined();
    expect(stats[3]!.change).toBe(`1 ${SchoolSummaryText.CLASS_WORD}`);
  });
});

describe("observation rows", () => {
  const data = { by_status: { PENDING: 6, IN_PROGRESS: 9, COMPLETED: 41, CANCELLED: 1 }, overdue: 2, due_this_week: 7, students_without_assignment: 3, completed_per_week: [] };

  it("lists four states with the tone of their dot, and the week in a note", () => {
    expect(summaryRows(data).map((row) => [row.label, row.value, row.tone])).toEqual([
      [ObservationSummaryText.WAITING, 6, BadgeTone.NEUTRAL],
      [ObservationSummaryText.IN_PROGRESS, 9, BadgeTone.WARNING],
      [ObservationSummaryText.OVERDUE, 2, BadgeTone.DANGER],
      [ObservationSummaryText.COMPLETED, 41, BadgeTone.SUCCESS],
    ]);
    expect(summaryNote(data)).toBe(`7 ${ObservationSummaryText.DUE_NOTE} · 3 ${ObservationSummaryText.WITHOUT_NOTE}`);
  });
});

describe("weekActivity", () => {
  it("reads the latest week, largest first, and gives the largest the accent", () => {
    const activity = weekActivity({
      attendance: [{ week_start: "2026-11-30", submitted: 1, corrected: 0 }, { week_start: "2026-12-07", submitted: 312, corrected: 18 }],
      observations: [{ week_start: "2026-12-07", assigned: 24, draft_saved: 0, completed: 0, cancelled: 0, viewed: 140 }],
    });
    expect(activity.weekStart).toBe("2026-12-07");
    expect(activity.rows.map((row) => [row.label, row.value, row.lead])).toEqual([
      [AuditSummaryText.ATTENDANCE_SUBMITTED, 312, true],
      [AuditSummaryText.OBSERVATIONS_VIEWED, 140, false],
      [AuditSummaryText.OBSERVATIONS_ASSIGNED, 24, false],
      [AuditSummaryText.ATTENDANCE_CORRECTED, 18, false],
    ]);
    expect(activity.rows[0]!.share).toBe(100);
  });

  it("has no week and no accent when nothing happened", () => {
    const activity = weekActivity({ attendance: [], observations: [] });
    expect(activity.weekStart).toBeNull();
    expect(activity.rows.every((row) => !row.lead && row.share === 0)).toBe(true);
  });
});
