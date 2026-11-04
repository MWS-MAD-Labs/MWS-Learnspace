import { describe, expect, it } from "vitest";
import { AttendanceStatus } from "#lib/constants/attendance.ts";
import { ChartText } from "#lib/constants/copy.ts";
import {
  STACK_ORDER,
  compositionSummary,
  dailyComposition,
  dailyRates,
  labelledIndexes,
  niceTicks,
  trendSummary,
} from "#lib/utils/recap-chart.ts";
import { WEEK_DAYS, attendanceRecap, recapStudent } from "./attendance-fixtures.ts";

const P = AttendanceStatus.PRESENT;
const L = AttendanceStatus.LATE;
const S = AttendanceStatus.SICK;
const E = AttendanceStatus.EXCUSED_ABSENCE;
const student = (id: string, days: (AttendanceStatus | null)[]) =>
  recapStudent({ student: { id: `5d2c0000-0000-4000-8000-00000000000${id}`, nis: null, full_name: `Student ${id}` }, days });

describe("dailyRates", () => {
  const recap = attendanceRecap([student("1", [P, L, S, null, null]), student("2", [P, S, null, null, null]), student("3", [S, E, null, null, null])]);

  it("counts present and late over the students recorded that day", () => {
    const [mon, tue, wed] = dailyRates(recap);

    expect(mon).toEqual({ date: WEEK_DAYS[0], rate: 66.7, recorded: 3 });
    expect(tue).toEqual({ date: WEEK_DAYS[1], rate: 33.3, recorded: 3 });
    expect(wed).toEqual({ date: WEEK_DAYS[2], rate: 0, recorded: 1 });
  });

  it("gives a day nobody was recorded no rate, not zero", () => {
    expect(dailyRates(recap).slice(3)).toEqual([
      { date: WEEK_DAYS[3], rate: null, recorded: 0 },
      { date: WEEK_DAYS[4], rate: null, recorded: 0 },
    ]);
  });

  it("is a day each, even with no students", () => {
    expect(dailyRates(attendanceRecap([]))).toHaveLength(WEEK_DAYS.length);
    expect(dailyRates(attendanceRecap([])).every((point) => point.rate === null)).toBe(true);
  });
});

describe("dailyComposition", () => {
  it("counts each status per day and leaves not recorded out", () => {
    const recap = attendanceRecap([student("1", [P, S, null, null, null]), student("2", [P, E, null, null, null])]);

    const [mon, tue, wed] = dailyComposition(recap);

    expect(mon!.counts).toEqual({ PRESENT: 2, LATE: 0, SICK: 0, EXCUSED_ABSENCE: 0, UNEXCUSED_ABSENCE: 0 });
    expect(tue!.counts).toEqual({ PRESENT: 0, LATE: 0, SICK: 1, EXCUSED_ABSENCE: 1, UNEXCUSED_ABSENCE: 0 });
    expect(Object.values(wed!.counts).every((count) => count === 0)).toBe(true);
  });
});

describe("STACK_ORDER", () => {
  it("holds every status once", () => {
    expect([...STACK_ORDER].sort()).toEqual(Object.values(AttendanceStatus).sort());
  });

  it("never puts the two close browns and greens next to each other", () => {
    const next = (a: AttendanceStatus, b: AttendanceStatus) => Math.abs(STACK_ORDER.indexOf(a) - STACK_ORDER.indexOf(b)) === 1;

    expect(next(P, L)).toBe(false);
    expect(next(S, L)).toBe(false);
  });
});

describe("niceTicks", () => {
  it.each([
    [0, [0, 1]],
    [4, [0, 1, 2, 3, 4]],
    [9, [0, 5, 10]],
    [23, [0, 10, 20, 30]],
    [100, [0, 50, 100]],
  ])("for %d", (max, expected) => {
    expect(niceTicks(max)).toEqual(expected);
  });

  it("always reaches the maximum", () => {
    for (const max of [1, 7, 13, 48, 120, 999]) expect(niceTicks(max).at(-1)!).toBeGreaterThanOrEqual(max);
  });
});

describe("labelledIndexes", () => {
  it("labels every day when there are few", () => {
    expect([...labelledIndexes(5)]).toEqual([0, 1, 2, 3, 4]);
  });

  it("labels about five when there are many, always the first and the last", () => {
    const picked = [...labelledIndexes(60)];

    expect(picked).toHaveLength(5);
    expect(picked[0]).toBe(0);
    expect(picked.at(-1)).toBe(59);
  });
});

describe("summaries", () => {
  it("names the lowest and the highest day of a trend", () => {
    const text = trendSummary(dailyRates(attendanceRecap([student("1", [P, S, null, null, null])])));

    expect(text).toContain(`${ChartText.LOWEST} 0%`);
    expect(text).toContain(`${ChartText.HIGHEST} 100%`);
  });

  it("says there is nothing when no day has a rate", () => {
    expect(trendSummary(dailyRates(attendanceRecap([student("1", [null, null, null, null, null])])))).toBe(ChartText.NO_DATA);
  });

  it("lists the total of every status", () => {
    const text = compositionSummary(dailyComposition(attendanceRecap([student("1", [P, P, S, null, null])])));

    expect(text).toContain("Present 2");
    expect(text).toContain("Sick 1");
    expect(text).toContain("Late 0");
  });
});
