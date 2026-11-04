import { describe, expect, it } from "vitest";
import { recapCsv, recapFileName } from "#lib/utils/recap-export.ts";
import { RecapDisplay } from "#lib/utils/recap.ts";
import { WEEK_DAYS, attendanceRecap, recapStudent } from "./attendance-fixtures.ts";

const lines = (csv: string) => csv.replace("﻿", "").trimEnd().split("\r\n");

describe("recapCsv", () => {
  const recap = attendanceRecap([
    recapStudent(),
    recapStudent({
      student: { id: "5d2c0000-0000-4000-8000-000000000002", nis: null, full_name: "Putri, Zed", },
      days: [null, null, null, null, null],
      totals: { PRESENT: 0, LATE: 0, SICK: 0, EXCUSED_ABSENCE: 0, UNEXCUSED_ABSENCE: 0, NOT_RECORDED: 5 },
      attendance_rate: null,
    }),
  ]);

  it("has five weekday columns, with the status written out, for a week", () => {
    const [header, ana, zed] = lines(recapCsv(recap, { display: RecapDisplay.WEEK, weekDays: WEEK_DAYS }));

    expect(header).toBe(`No.,NIS,Student,${WEEK_DAYS.join(",")},Present,Late,Sick,Excused,Unexcused,Attendance Rate (%)`);
    expect(ana).toBe("1,2400123,Ana,Present,Late,,Sick,Present,2,1,1,0,0,75");
    expect(zed).toBe('2,,"Putri, Zed",,,,,,0,0,0,0,0,');
  });

  it("has one full status for a day", () => {
    const [header, ana] = lines(recapCsv(recap, { display: RecapDisplay.DAY }));

    expect(header).toBe("No.,NIS,Student,Status");
    expect(ana).toBe("1,2400123,Ana,Present");
  });

  it("has totals only for longer periods", () => {
    const [header, ana] = lines(recapCsv(recap, { display: RecapDisplay.TOTALS }));

    expect(header).toBe("No.,NIS,Student,Present,Late,Sick,Excused,Unexcused,Not Recorded,Attendance Rate (%)");
    expect(ana).toBe("1,2400123,Ana,2,1,1,0,0,1,75");
  });

  it("leaves the rate empty, not zero, when nothing was recorded", () => {
    expect(lines(recapCsv(recap, { display: RecapDisplay.TOTALS }))[2]!.endsWith(",5,")).toBe(true);
  });

  it("has only the header for a class without students", () => {
    expect(lines(recapCsv(attendanceRecap([]), { display: RecapDisplay.TOTALS }))).toHaveLength(1);
  });
});

describe("recapFileName", () => {
  it("names the file after the period", () => {
    expect(recapFileName({ from: "2026-10-26", to: "2026-10-30" })).toBe("attendance-recap-2026-10-26_2026-10-30.csv");
  });
});
