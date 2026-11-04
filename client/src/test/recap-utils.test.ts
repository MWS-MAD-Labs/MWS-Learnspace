import { describe, expect, it } from "vitest";
import { AttendanceStatus } from "#lib/constants/attendance.ts";
import { ClassText, RecapText } from "#lib/constants/copy.ts";
import { RecapColumn, recapCell, recapDayColumns, recapTotalsColumns, recapWeekColumns } from "#lib/utils/recap.ts";
import { WEEK_DAYS, recapStudent } from "./attendance-fixtures.ts";

const labels = (columns: { label: string }[]) => columns.map((column) => column.label);

describe("recap columns", () => {
  it("has a status column for a day", () => {
    expect(labels(recapDayColumns())).toEqual(["No.", "NIS", "Student", RecapText.STATUS]);
  });

  it("has five stable weekday columns and then the totals for a week", () => {
    expect(labels(recapWeekColumns(WEEK_DAYS))).toEqual([
      "No.", "NIS", "Student", "Mon", "Tue", "Wed", "Thu", "Fri",
      "Present", "Late", "Sick", "Excused", "Unexcused", RecapText.RATE,
    ]);
    expect(recapWeekColumns(WEEK_DAYS).slice(3, 8).map((column) => column.sublabel)).toEqual(["26 Oct", "27 Oct", "28 Oct", "29 Oct", "30 Oct"]);
  });

  it("has only totals for a semester or a range of your own", () => {
    expect(labels(recapTotalsColumns())).toEqual([
      "No.", "NIS", "Student", "Present", "Late", "Sick", "Excused", "Unexcused", RecapText.NOT_RECORDED, RecapText.RATE,
    ]);
  });
});

describe("recapCell", () => {
  const student = recapStudent();
  const columns = recapWeekColumns(WEEK_DAYS);
  const cell = (label: string, index = 0, row = student) => recapCell(row, columns.find((column) => column.label === label)!, WEEK_DAYS, index);

  it("writes one plain value per cell", () => {
    expect([cell("No.", 2), cell("NIS"), cell("Student")]).toEqual(["3", "2400123", "Ana"]);
    expect(cell("NIS", 0, recapStudent({ student: { ...student.student, nis: null } }))).toBe(ClassText.EMPTY_VALUE);
  });

  it("shows the status of each day as a letter, and a dash when not recorded", () => {
    expect(WEEK_DAYS.map((day) => recapCell(student, columns.find((column) => column.key.endsWith(day))!, WEEK_DAYS, 0))).toEqual(["P", "L", "-", "S", "P"]);
  });

  it("writes the full status for a day", () => {
    expect(recapCell(student, recapDayColumns().at(-1)!, WEEK_DAYS, 0)).toBe("Present");
  });

  it("shows the totals and the rate", () => {
    expect([cell("Present"), cell("Late"), cell("Sick"), cell("Excused"), cell("Unexcused")]).toEqual(["2", "1", "1", "0", "0"]);
    expect(cell(RecapText.RATE)).toBe("75%");
    expect(cell(RecapText.RATE, 0, recapStudent({ attendance_rate: null }))).toBe(ClassText.EMPTY_VALUE);
  });

  it("shows how many days were not recorded in the totals table", () => {
    const column = recapTotalsColumns().find((item) => item.key === RecapColumn.NOT_RECORDED)!;
    expect(recapCell(student, column, WEEK_DAYS, 0)).toBe("1");
  });

  it("keeps every status the server knows in the totals", () => {
    expect(Object.values(AttendanceStatus)).toHaveLength(5);
  });
});
