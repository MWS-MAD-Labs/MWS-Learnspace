import { describe, expect, it } from "vitest";
import { SchoolHourText } from "#lib/constants/copy.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { Weekday, WEEKDAYS } from "#lib/constants/school-hour.ts";
import {
  daysText,
  emptySchoolHourForm,
  hasSchoolHourErrors,
  schoolHourCell,
  schoolHourErrors,
  sortSchoolHours,
  toSchoolHourBody,
  toSchoolHourForm,
} from "#lib/utils/school-hour.ts";
import { HOUR_ID, KINDERGARTEN_UNIT, OTHER_HOUR_ID, schoolHourItem } from "./school-hour-fixtures.ts";

const valid = () => ({ ...emptySchoolHourForm(), unitId: "u", name: "Regular", start: "07:00", end: "15:00" });

describe("schoolHourErrors", () => {
  it("starts with the whole week and nothing else filled in", () => {
    expect(emptySchoolHourForm().days).toEqual(WEEKDAYS);
    expect(schoolHourErrors(emptySchoolHourForm())).toEqual({
      unit: SchoolHourText.UNIT_REQUIRED,
      name: SchoolHourText.NAME_REQUIRED,
      times: SchoolHourText.TIME_REQUIRED,
    });
  });

  it("accepts a complete form, with or without dates", () => {
    expect(hasSchoolHourErrors(schoolHourErrors(valid()))).toBe(false);
    expect(schoolHourErrors({ ...valid(), from: "2027-03-01", to: "2027-03-30" })).toEqual({});
  });

  it("wants a start that is earlier than the end", () => {
    expect(schoolHourErrors({ ...valid(), start: "15:00", end: "07:00" }).times).toBe(SchoolHourText.TIME_ORDER);
    expect(schoolHourErrors({ ...valid(), start: "07:00", end: "07:00" }).times).toBe(SchoolHourText.TIME_ORDER);
    expect(schoolHourErrors({ ...valid(), start: "07:00", end: "07:01" }).times).toBeUndefined();
  });

  it("wants both times, as HH:MM", () => {
    expect(schoolHourErrors({ ...valid(), start: "" }).times).toBe(SchoolHourText.TIME_REQUIRED);
    expect(schoolHourErrors({ ...valid(), end: "7pm" }).times).toBe(SchoolHourText.TIME_REQUIRED);
  });

  it("wants a name within its limit, and at least one day", () => {
    expect(schoolHourErrors({ ...valid(), name: "  " }).name).toBe(SchoolHourText.NAME_REQUIRED);
    expect(schoolHourErrors({ ...valid(), name: "x".repeat(LIMITS.SCHOOL_HOUR_NAME_MAX + 1) }).name).toBe(SchoolHourText.NAME_REQUIRED);
    expect(schoolHourErrors({ ...valid(), name: "x".repeat(LIMITS.SCHOOL_HOUR_NAME_MAX) }).name).toBeUndefined();
    expect(schoolHourErrors({ ...valid(), days: [] }).days).toBe(SchoolHourText.DAYS_REQUIRED);
  });

  it("wants both dates or neither, in order, and at most 366 days", () => {
    expect(schoolHourErrors({ ...valid(), from: "2027-03-01" }).dates).toBe(SchoolHourText.DATES_TOGETHER);
    expect(schoolHourErrors({ ...valid(), to: "2027-03-01" }).dates).toBe(SchoolHourText.DATES_TOGETHER);
    expect(schoolHourErrors({ ...valid(), from: "2027-03-30", to: "2027-03-01" }).dates).toBe(SchoolHourText.DATE_ORDER);
    expect(schoolHourErrors({ ...valid(), from: "2027-01-01", to: "2028-01-01" }).dates).toBeUndefined();
    expect(schoolHourErrors({ ...valid(), from: "2027-01-01", to: "2028-01-02" }).dates).toBe(SchoolHourText.TOO_LONG);
  });
});

describe("form and body", () => {
  it("fills the form from an entry and turns it back into the same body", () => {
    const item = schoolHourItem({ start_date: "2027-03-01", end_date: "2027-03-30", days: [Weekday.MONDAY, Weekday.FRIDAY] });
    const form = toSchoolHourForm(item);

    expect(form).toMatchObject({ id: HOUR_ID, unitId: item.unit.id, name: "Regular", start: "07:00", end: "15:00", from: "2027-03-01", to: "2027-03-30" });
    expect(toSchoolHourBody(form)).toEqual({
      unit_id: item.unit.id,
      name: "Regular",
      start_time: "07:00",
      end_time: "15:00",
      days: [Weekday.MONDAY, Weekday.FRIDAY],
      start_date: "2027-03-01",
      end_date: "2027-03-30",
    });
  });

  it("sends no dates for a regular schedule, a trimmed name, and the days in week order", () => {
    const body = toSchoolHourBody({ ...valid(), name: "  Regular ", days: [Weekday.FRIDAY, Weekday.MONDAY] });

    expect([body.name, body.start_date, body.end_date, body.days]).toEqual(["Regular", null, null, [Weekday.MONDAY, Weekday.FRIDAY]]);
  });
});

describe("daysText", () => {
  it("shortens a run of days to its ends, and lists the others", () => {
    expect(daysText(WEEKDAYS)).toBe("Mon to Fri");
    expect(daysText([Weekday.TUESDAY, Weekday.WEDNESDAY, Weekday.THURSDAY])).toBe("Tue to Thu");
    expect(daysText([Weekday.MONDAY, Weekday.WEDNESDAY])).toBe("Mon, Wed");
    expect(daysText([Weekday.MONDAY, Weekday.TUESDAY])).toBe("Mon, Tue");
    expect(daysText([Weekday.MONDAY, Weekday.TUESDAY, Weekday.THURSDAY])).toBe("Mon, Tue, Thu");
    expect(daysText([Weekday.FRIDAY])).toBe("Fri");
  });

  it("does not depend on the order the days arrive in", () => {
    expect(daysText([Weekday.FRIDAY, Weekday.MONDAY, Weekday.WEDNESDAY, Weekday.THURSDAY, Weekday.TUESDAY])).toBe("Mon to Fri");
  });
});

describe("schoolHourSummary", () => {
  it("counts the units and schedules, and the dated ones when there are any", async () => {
    const { schoolHourSummary } = await import("#lib/utils/school-hour.ts");
    const dated = schoolHourItem({ id: "d", start_date: "2027-03-01", end_date: "2027-03-30" });
    expect(schoolHourSummary([schoolHourItem()])).toBe("1 unit · 1 schedule");
    expect(schoolHourSummary([schoolHourItem(), dated])).toBe("1 unit · 2 schedules, 1 of them dated");
  });
});

describe("table", () => {
  it("shows one value per cell, with a dash for no date", () => {
    const item = schoolHourItem();

    expect(["unit", "name", "days", "starts", "ends", "from", "to"].map((key) => schoolHourCell(item, key))).toEqual(["Elementary", "Regular", "Mon to Fri", "07:00", "15:00", "-", "-"]);
    expect(schoolHourCell(schoolHourItem({ start_date: "2027-03-01", end_date: "2027-03-30" }), "from")).toBe("Mon, 1 Mar 2027");
  });

  it("lists units by name, the regular schedule before the dated ones, then by time", () => {
    const rows = sortSchoolHours([
      schoolHourItem({ id: "d", name: "Dated", start_date: "2027-03-01", end_date: "2027-03-30" }),
      schoolHourItem({ id: "k", name: "Kinder", unit: KINDERGARTEN_UNIT }),
      schoolHourItem({ id: "late", name: "Late", start_time: "09:00", end_time: "16:00" }),
      schoolHourItem({ id: OTHER_HOUR_ID, name: "Early", start_time: "06:00", end_time: "10:00" }),
    ]);

    expect(rows.map((row) => row.name)).toEqual(["Early", "Late", "Dated", "Kinder"]);
  });
});
