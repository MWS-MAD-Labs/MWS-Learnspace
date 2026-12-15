import { describe, expect, it } from "vitest";
import { ReportScale } from "#lib/constants/class-report.ts";
import { distributionLegend, distributionRows } from "#lib/utils/class-report-progress.ts";
import { interventionWeek } from "#lib/utils/mtss-intervention.ts";
import { attendanceCard, meanRate, rateChangeText } from "#lib/utils/recap-chart.ts";
import { overviewColumns, OverviewSection } from "#lib/utils/class-overview.ts";
import { attendanceRecap, recapStudent } from "./attendance-fixtures.ts";

const SUBJECT = "5a1e0000-0000-4000-8000-000000000001";
const month = (subjects: { scale: ReportScale; level_names?: string[]; levels: number[] }[], students = 10) => ({
  month: "2026-12",
  status: "DRAFT",
  narrative_status: null,
  stage: "NONE",
  students,
  subjects: subjects.map((subject, index) => ({ subject_id: `${SUBJECT.slice(0, -1)}${index}`, name: `Subject ${index}`, marked_students: 0, average: null, ...subject })),
}) as never;

describe("the cards of the class Overview", () => {
  it("divides each subject of the month among its levels and the students not marked yet, with how many stand at the top", () => {
    const [row] = distributionRows(month([{ scale: ReportScale.EXPLORING, levels: [2, 3, 4] }]));

    expect(row!.parts.map((part) => Math.round(part.share))).toEqual([20, 30, 40]);
    expect(row!.parts.map((part) => part.tone)).toEqual(["low", "mid", "top"]);
    expect(row!.notMarked).toBe(1);
    expect(row!.top).toBe("4 thriving");
    expect(row!.aria).toBe("Subject 0: 2 exploring, 3 emerging, 4 thriving, 1 not marked");
  });

  it("names the legend after the scale when every subject shares one, else by order", () => {
    const names = (legend: { name: string }[]) => legend.map((item) => item.name);
    expect(names(distributionLegend(month([{ scale: ReportScale.EXPLORING, levels: [0, 0, 0] }])))).toEqual(["Exploring", "Emerging", "Thriving", "Not marked"]);
    expect(names(distributionLegend(month([{ scale: ReportScale.EXPLORING, levels: [0, 0, 0] }, { scale: ReportScale.BEGINNER, levels: [0, 0, 0] }])))).toEqual(["Lowest level", "Middle levels", "Top level", "Not marked"]);
    // A scale the unit named with five levels: each name, the ones between in the middle tone.
    const five = distributionLegend(month([{ scale: ReportScale.BEGINNER, level_names: ["A", "B", "C", "D", "E"], levels: [0, 0, 0, 0, 0] }]));
    expect(five.map((item) => item.tone)).toEqual(["low", "mid", "mid", "mid", "top", null]);
  });

  it("tells the mean rate of the month to one decimal against the month before, and the unexcused days", () => {
    const current = attendanceRecap([recapStudent({ attendance_rate: 96 }), recapStudent({ attendance_rate: 96.3, totals: { PRESENT: 2, LATE: 0, SICK: 0, EXCUSED_ABSENCE: 0, UNEXCUSED_ABSENCE: 3, NOT_RECORDED: 0 } })]);
    const previous = attendanceRecap([recapStudent({ attendance_rate: 95.3 })]);

    expect(meanRate(current)).toBe(96.2);
    expect(attendanceCard(current, previous)).toEqual({ rate: 96.2, change: 0.9, unexcused: 3, students: 2 });
    expect(attendanceCard(current, null).change).toBeNull();
    expect(rateChangeText(0.8, "November")).toBe("+0.8 pts vs November");
    expect(rateChangeText(-1.25, "November")).toBe("-1.3 pts vs November");
    expect(rateChangeText(0, "November")).toBe("No change vs November");
  });

  it("counts the week of an intervention from its start, between the first and the last", () => {
    const item = { started_on: "2026-11-16", duration_weeks: 8 };
    expect(interventionWeek(item, "2026-11-16")).toBe(1);
    expect(interventionWeek(item, "2026-12-10")).toBe(4);
    expect(interventionWeek(item, "2027-03-01")).toBe(8);
    expect(interventionWeek(item, "2026-11-01")).toBe(1);
  });

  it("keeps the wide column empty for someone who sees only the attendance", () => {
    expect(overviewColumns([OverviewSection.ATTENDANCE])).toEqual({ main: [], side: [OverviewSection.ATTENDANCE] });
    expect(overviewColumns([OverviewSection.ATTENTION, OverviewSection.REPORTS, OverviewSection.MONTHLY_REPORT, OverviewSection.ATTENDANCE, OverviewSection.INTERVENTIONS])).toEqual({
      main: [OverviewSection.ATTENTION, OverviewSection.MONTHLY_REPORT],
      side: [OverviewSection.REPORTS, OverviewSection.ATTENDANCE, OverviewSection.INTERVENTIONS],
    });
  });
});
