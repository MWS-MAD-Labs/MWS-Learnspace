import { describe, expect, it } from "vitest";
import { AttendanceStatus } from "#lib/constants/attendance.ts";
import { ClassText, RecapText } from "#lib/constants/copy.ts";
import { RecapColumn, recapCell, recapMatrixColumns, recapTotalsColumns } from "#lib/utils/recap.ts";
import { WEEK_DAYS, recapStudent } from "./attendance-fixtures.ts";

const labels = (columns: { label: string }[]) => columns.map((column) => column.label);

describe("recap columns", () => {
  it("has a column per school day and then the totals, for a week or a month", () => {
    expect(labels(recapMatrixColumns(WEEK_DAYS))).toEqual([
      "No.", "NIS", "Student", "Mon 26", "Tue 27", "Wed 28", "Thu 29", "Fri 30",
      "Present", "Late", "Sick", "Excused", "Unexcused", RecapText.RATE,
    ]);
  });

  it("has only totals for a semester or a range of your own", () => {
    expect(labels(recapTotalsColumns())).toEqual([
      "No.", "NIS", "Student", "Present", "Late", "Sick", "Excused", "Unexcused", RecapText.NOT_RECORDED, RecapText.RATE,
    ]);
  });
});

describe("recapCell", () => {
  const student = recapStudent();
  const columns = recapMatrixColumns(WEEK_DAYS);
  const cell = (label: string, index = 0, row = student) => recapCell(row, columns.find((column) => column.label === label)!, WEEK_DAYS, index);

  it("writes one plain value per cell", () => {
    expect([cell("No.", 2), cell("NIS"), cell("Student")]).toEqual(["3", "2400123", "Ana"]);
    expect(cell("NIS", 0, recapStudent({ student: { ...student.student, nis: null } }))).toBe(ClassText.EMPTY_VALUE);
  });

  it("shows the status of each day as a letter, and a dash when not recorded", () => {
    expect(WEEK_DAYS.map((day) => recapCell(student, columns.find((column) => column.label === `${["Mon", "Tue", "Wed", "Thu", "Fri"][WEEK_DAYS.indexOf(day)]} ${Number(day.slice(8))}`)!, WEEK_DAYS, 0))).toEqual(["P", "L", "-", "S", "P"]);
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
