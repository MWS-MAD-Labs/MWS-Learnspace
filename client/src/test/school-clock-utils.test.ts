import { describe, expect, it } from "vitest";
import { ClockText } from "#lib/constants/copy.ts";
import { Weekday, WEEKDAYS } from "#lib/constants/school-hour.ts";
import {
  MAX_RINGS,
  NoSchoolReason,
  UnitState,
  clockLine,
  dialArcs,
  formatRemaining,
  handAngles,
  minutesOf,
  scheduleFor,
  schoolMoment,
  unitClocks,
  unitRings,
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

describe("handAngles", () => {
  const angles = (time: string) => handAngles(schoolMoment(at(time)));

  it("puts the hands straight up at 12:00:00", () => {
    expect(angles("12:00:00")).toEqual({ hour: 0, minute: 0, second: 0 });
    expect(angles("00:00:00")).toEqual({ hour: 0, minute: 0, second: 0 });
  });

  it("turns the hour hand 30 degrees an hour on a 12 hour dial", () => {
    expect(angles("03:00:00").hour).toBe(90);
    expect(angles("15:00:00").hour).toBe(90);
    expect(angles("06:00:00").hour).toBe(180);
    expect(angles("09:00:00").hour).toBe(270);
  });

  it("moves the hour hand on between the hours", () => {
    expect(angles("03:30:00").hour).toBe(105);
    expect(angles("11:59:00").hour).toBeCloseTo(359.5, 5);
  });

  it("turns the minute hand 6 degrees a minute, creeping with the seconds", () => {
    expect(angles("10:15:00").minute).toBe(90);
    expect(angles("10:30:00").minute).toBe(180);
    expect(angles("10:30:30").minute).toBe(183);
  });

  it("turns the second hand 6 degrees a second", () => {
    expect([angles("10:00:15").second, angles("10:00:30").second, angles("10:00:45").second]).toEqual([90, 180, 270]);
  });
});

describe("dialArcs and unitRings", () => {
  const clocks = (entries = [primary, kinder]) => unitClocks(entries, at("10:00"), none);

  it("draws the school day of each unit on the 12 hour dial", () => {
    const arcs = dialArcs(clocks());
    const elementary = arcs.find((arc) => arc.unitId === PRIMARY_UNIT.id)!;

    // 07:00 to 15:00 is 8 hours: from 210 degrees, sweeping 240.
    expect([elementary.from, elementary.sweep, elementary.to]).toEqual([210, 240, 450]);
  });

  it("gives each unit its own ring, by name, so a colour never moves to another unit", () => {
    const rings = unitRings(clocks());

    expect([rings.get(PRIMARY_UNIT.id), rings.get(KINDERGARTEN_UNIT.id)]).toEqual([0, 1]);
    // The order of what comes next changes through the day; the rings do not.
    expect([...unitRings(unitClocks([primary, kinder], at("13:00"), none)).entries()]).toEqual([...rings.entries()]);
  });

  it("fills the ring for a day of twelve hours or more", () => {
    const [arc] = dialArcs(clocks([schoolHourItem({ start_time: "06:00", end_time: "19:00" })]));
    expect(arc!.sweep).toBe(360);
  });

  it("leaves out a unit with no school today, and units past the last ring", () => {
    expect(dialArcs(unitClocks([primary], at("10:00", "2026-11-07"), none))).toEqual([]);
    const many = Array.from({ length: MAX_RINGS + 2 }, (_, index) =>
      schoolHourItem({ id: `h${index}`, unit: { id: `b2c40000-0000-4000-8000-00000000010${index}`, name: `Unit ${index}` } }),
    );
    expect(dialArcs(clocks(many)).map((arc) => arc.ring)).toEqual([0, 1, 2, 3]);
  });
});
