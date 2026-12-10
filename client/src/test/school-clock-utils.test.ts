import { describe, expect, it } from "vitest";
import { ClockText } from "#lib/constants/copy.ts";
import { Weekday, WEEKDAYS } from "#lib/constants/school-hour.ts";
import {
  NoSchoolReason,
  UnitState,
  clockDate,
  clockHeadline,
  clockLine,
  clockLines,
  clockTime,
  formatRemaining,
  minutesOf,
  scheduleFor,
  schoolMoment,
  unitClocks,
  headerClockLabel
} from "#lib/utils/school-clock.ts";
import { KINDERGARTEN_UNIT, OTHER_HOUR_ID, PRIMARY_UNIT, schoolHourItem } from "./school-hour-fixtures.ts";

// Wednesday 4 November 2026, school time (UTC+7). 05:00 UTC is 12:00 in Jakarta.
const at = (time: string, date = "2026-11-04") => new Date(`${date}T${time}+07:00`);
const none = () => null;

const primary = schoolHourItem({ start_time: "07:00", end_time: "15:00" });
const kinder = schoolHourItem({ id: OTHER_HOUR_ID, name: "Kinder", unit: KINDERGARTEN_UNIT, start_time: "07:30", end_time: "12:00" });

describe("schoolMoment", () => {
  it("reads the school's own date and time, not the machine's", () => {
    // 17:30 UTC on 3 November is already 00:30 on 4 November in Jakarta.
    expect(schoolMoment(new Date("2026-11-03T17:30:15Z"))).toEqual({ date: "2026-11-04", weekday: Weekday.WEDNESDAY, minutes: 30, seconds: 15 });
  });

  it("has no weekday on a weekend", () => {
    expect(schoolMoment(at("10:00", "2026-11-07")).weekday).toBeNull();
    expect(schoolMoment(at("10:00", "2026-11-08")).weekday).toBeNull();
  });

  it("counts midnight as minute zero and the last second of the day", () => {
    expect(schoolMoment(at("00:00:00")).minutes).toBe(0);
    expect(schoolMoment(at("23:59:59"))).toMatchObject({ minutes: 1439, seconds: 59 });
  });

  it("names Monday to Friday", () => {
    expect(["2026-11-02", "2026-11-03", "2026-11-04", "2026-11-05", "2026-11-06"].map((date) => schoolMoment(at("09:00", date)).weekday)).toEqual(WEEKDAYS);
  });
});

describe("minutesOf", () => {
  it("turns HH:MM into minutes since midnight", () => {
    expect([minutesOf("00:00"), minutesOf("07:30"), minutesOf("23:59")]).toEqual([0, 450, 1439]);
  });
});

describe("scheduleFor", () => {
  const ramadan = schoolHourItem({ id: "r", name: "Ramadan", start_time: "08:00", end_time: "13:00", start_date: "2026-11-01", end_date: "2026-11-30" });

  it("gives the regular schedule on the days it names", () => {
    expect(scheduleFor([primary], PRIMARY_UNIT.id, "2026-11-04", Weekday.WEDNESDAY)).toBe(primary);
    expect(scheduleFor([schoolHourItem({ days: [Weekday.MONDAY] })], PRIMARY_UNIT.id, "2026-11-04", Weekday.WEDNESDAY)).toBeNull();
  });

  it("prefers a dated schedule that holds the day, ends included", () => {
    expect(scheduleFor([primary, ramadan], PRIMARY_UNIT.id, "2026-11-04", Weekday.WEDNESDAY)).toBe(ramadan);
    expect(scheduleFor([primary, ramadan], PRIMARY_UNIT.id, "2026-11-01", Weekday.WEDNESDAY)).toBe(ramadan);
    expect(scheduleFor([primary, ramadan], PRIMARY_UNIT.id, "2026-11-30", Weekday.WEDNESDAY)).toBe(ramadan);
  });

  it("falls back to the regular schedule outside the dates, or on a day the dated one does not name", () => {
    expect(scheduleFor([primary, ramadan], PRIMARY_UNIT.id, "2026-12-01", Weekday.WEDNESDAY)).toBe(primary);
    expect(scheduleFor([primary, ramadan], PRIMARY_UNIT.id, "2026-10-31", Weekday.WEDNESDAY)).toBe(primary);
    expect(scheduleFor([primary, { ...ramadan, days: [Weekday.MONDAY] }], PRIMARY_UNIT.id, "2026-11-04", Weekday.WEDNESDAY)).toBe(primary);
  });

  it("only looks at the unit asked for, and gives nothing on a weekend", () => {
    expect(scheduleFor([primary], KINDERGARTEN_UNIT.id, "2026-11-04", Weekday.WEDNESDAY)).toBeNull();
    expect(scheduleFor([primary], PRIMARY_UNIT.id, "2026-11-07", null)).toBeNull();
  });
});

describe("unitClocks", () => {
  const one = (time: string, entries = [primary], holiday: (date: string) => string | null = none) => unitClocks(entries, at(time), holiday)[0]!;

  it("is before school until the start minute, then in session", () => {
    expect(one("06:59:59")).toMatchObject({ state: UnitState.BEFORE, remaining: 1 });
    expect(one("07:00:00")).toMatchObject({ state: UnitState.IN_SESSION, remaining: 480 });
  });

  it("is in session until the dismissal minute, then dismissed with nothing left", () => {
    expect(one("14:59:59")).toMatchObject({ state: UnitState.IN_SESSION, remaining: 1 });
    expect(one("15:00:00")).toMatchObject({ state: UnitState.DISMISSED, remaining: null });
    expect(one("23:00:00").state).toBe(UnitState.DISMISSED);
  });

  it("counts the time left up to the next whole minute", () => {
    expect(one("12:00:00").remaining).toBe(180);
    expect(one("12:00:30").remaining).toBe(180);
    expect(one("12:00:59").remaining).toBe(180);
    expect(one("12:01:00").remaining).toBe(179);
    expect(one("05:00:01").remaining).toBe(120);
  });

  it("is before school at midnight", () => {
    expect(one("00:00:00")).toMatchObject({ state: UnitState.BEFORE, remaining: 420 });
  });

  it("has no school on a weekend, with its reason", () => {
    const [clock] = unitClocks([primary], at("10:00", "2026-11-07"), none);
    expect(clock).toMatchObject({ state: UnitState.NO_SCHOOL, reason: NoSchoolReason.WEEKEND, remaining: null });
  });

  it("has no school on a holiday, and names it", () => {
    const clock = one("10:00", [primary], (date) => (date === "2026-11-04" ? "Idul Fitri" : null));
    expect(clock).toMatchObject({ state: UnitState.NO_SCHOOL, reason: NoSchoolReason.HOLIDAY, holidayName: "Idul Fitri" });
  });

  it("has no school when the unit has no hours that day", () => {
    const clock = one("10:00", [schoolHourItem({ days: [Weekday.MONDAY] })]);
    expect(clock).toMatchObject({ state: UnitState.NO_SCHOOL, reason: NoSchoolReason.NO_HOURS });
  });

  it("keeps the dated schedule over the regular one", () => {
    const dated = schoolHourItem({ id: "d", start_time: "08:00", end_time: "13:00", start_date: "2026-11-01", end_date: "2026-11-30" });
    expect(one("12:00", [primary, dated])).toMatchObject({ state: UnitState.IN_SESSION, remaining: 60, entry: dated });
  });

  it("puts the unit with the nearest start or dismissal first", () => {
    const clocks = unitClocks([primary, kinder], at("11:00"), none);

    expect(clocks.map((clock) => [clock.unit.name, clock.remaining])).toEqual([
      ["Kindergarten", 60],
      ["Elementary", 240],
    ]);
  });

  it("puts units with nothing left after those with something to come, by name", () => {
    const clocks = unitClocks([primary, kinder, schoolHourItem({ id: "x", unit: { id: "b2c40000-0000-4000-8000-000000000009", name: "Aaa" }, days: [Weekday.MONDAY] })], at("13:00"), none);

    expect(clocks.map((clock) => [clock.unit.name, clock.state])).toEqual([
      ["Elementary", UnitState.IN_SESSION],
      ["Aaa", UnitState.NO_SCHOOL],
      ["Kindergarten", UnitState.DISMISSED],
    ]);
  });

  it("lists a unit once however many schedules it has", () => {
    expect(unitClocks([primary, schoolHourItem({ id: "d", start_date: "2027-01-01", end_date: "2027-01-31" })], at("10:00"), none)).toHaveLength(1);
  });

  it("is empty when there are no schedules", () => {
    expect(unitClocks([], at("10:00"), none)).toEqual([]);
  });
});

describe("formatRemaining and clockLine", () => {
  it("writes minutes, hours, or both", () => {
    expect([1, 45, 60, 80, 120, 185].map(formatRemaining)).toEqual(["1 min", "45 min", "1 h", "1 h 20 min", "2 h", "3 h 5 min"]);
  });

  it("says what comes next for each state", () => {
    const [before] = unitClocks([primary], at("06:00"), none);
    const [during] = unitClocks([primary], at("13:40"), none);
    const [after] = unitClocks([primary], at("16:00"), none);

    expect(clockLine(before!)).toBe(`${ClockText.STARTS} 07:00, ${ClockText.IN} 1 h`);
    expect(clockLine(during!)).toBe(`${ClockText.DISMISSAL} 15:00, ${ClockText.IN} 1 h 20 min`);
    expect(clockLine(after!)).toBe(`${ClockText.DISMISSED} 15:00`);
  });

  it("says why there is no school", () => {
    expect(clockLine(unitClocks([primary], at("10:00", "2026-11-07"), none)[0]!)).toBe(ClockText.NO_SCHOOL_WEEKEND);
    expect(clockLine(unitClocks([primary], at("10:00"), () => "Idul Fitri")[0]!)).toBe(`${ClockText.NO_SCHOOL_HOLIDAY} Idul Fitri`);
    expect(clockLine(unitClocks([schoolHourItem({ days: [Weekday.MONDAY] })], at("10:00"), none)[0]!)).toBe(ClockText.NO_HOURS_TODAY);
  });
});

describe("clockTime and clockDate", () => {
  it("writes the school's time as HH:MM, with the leading zero", () => {
    expect([clockTime(at("07:05:59")), clockTime(at("00:00:00")), clockTime(at("23:59:59")), clockTime(at("12:30"))]).toEqual(["07:05", "00:00", "23:59", "12:30"]);
  });

  it("uses the time of the school, not of the machine", () => {
    // 17:30 UTC on 3 November is 00:30 on 4 November in Jakarta.
    expect([clockTime(new Date("2026-11-03T17:30:00Z")), clockDate(new Date("2026-11-03T17:30:00Z"))]).toEqual(["00:30", "Wed, 4 Nov 2026"]);
  });

  it("writes the date as weekday, day, short month and year on one line", () => {
    expect(clockDate(at("09:00", "2026-11-04"))).toBe("Wed, 4 Nov 2026");
    expect(clockDate(at("09:00", "2026-12-25"))).toBe("Fri, 25 Dec 2026");
    expect(clockDate(at("09:00", "2027-01-01"))).toBe("Fri, 1 Jan 2027");
    expect(clockDate(at("09:00", "2026-11-07"))).toBe("Sat, 7 Nov 2026");
  });
});

describe("clockHeadline", () => {
  const headline = (time: string, entries = [primary, kinder], holiday: (date: string) => string | null = none, date = "2026-11-04") =>
    clockHeadline(unitClocks(entries, at(time, date), holiday));

  it("names the unit that has the next dismissal, with how long is left", () => {
    expect(headline("11:00")).toBe("Kindergarten dismissal 12:00, in 1 h");
  });

  it("names the unit that starts next when school has not begun", () => {
    expect(headline("06:35")).toBe("Elementary starts 07:00, in 25 min");
  });

  it("picks the nearest event over every unit, and moves on once a unit is dismissed", () => {
    expect(headline("07:10")).toBe("Kindergarten starts 07:30, in 20 min");
    expect(headline("12:00")).toBe("Elementary dismissal 15:00, in 3 h");
  });

  it("stops at the dismissal minute of the last unit", () => {
    expect(headline("14:59:30")).toBe("Elementary dismissal 15:00, in 1 min");
    expect(headline("15:00:00")).toBeNull();
    expect(headline("20:00")).toBeNull();
  });

  it("says nothing on a weekend, on a holiday, or when no unit has hours that day", () => {
    expect(headline("10:00", [primary, kinder], none, "2026-11-07")).toBeNull();
    expect(headline("10:00", [primary, kinder], () => "Idul Fitri")).toBeNull();
    expect(headline("10:00", [schoolHourItem({ days: [Weekday.MONDAY] })])).toBeNull();
  });

  it("says nothing when there are no school hours", () => {
    expect(headline("10:00", [])).toBeNull();
  });

  it("is one line, with no line break", () => {
    expect(headline("11:00")).not.toContain("\n");
  });
});

describe("clockLines", () => {
  it("gives every unit its own line, name first, nearest event first", () => {
    expect(clockLines(unitClocks([primary, kinder], at("11:00"), none))).toEqual([
      `Kindergarten: ${ClockText.DISMISSAL} 12:00, ${ClockText.IN} 1 h`,
      `Elementary: ${ClockText.DISMISSAL} 15:00, ${ClockText.IN} 4 h`,
    ]);
  });

  it("includes the units that are done or have no school, so the tooltip is the whole picture", () => {
    expect(clockLines(unitClocks([primary, kinder], at("13:00"), none))).toEqual([
      `Elementary: ${ClockText.DISMISSAL} 15:00, ${ClockText.IN} 2 h`,
      `Kindergarten: ${ClockText.DISMISSED} 12:00`,
    ]);
    expect(clockLines(unitClocks([primary], at("10:00", "2026-11-07"), none))).toEqual([`Elementary: ${ClockText.NO_SCHOOL_WEEKEND}`]);
  });

  it("is empty when there are no school hours", () => {
    expect(clockLines([])).toEqual([]);
  });
});

describe("headerClockLabel", () => {
  it("gives the day, the date and the time in the school's time zone", () => {
    expect(headerClockLabel(new Date("2026-12-09T01:42:00Z"))).toBe("Wednesday, 9 December 2026 · 08:42");
    expect(headerClockLabel(new Date("2026-12-09T17:05:00Z"))).toBe("Thursday, 10 December 2026 · 00:05");
  });
});
