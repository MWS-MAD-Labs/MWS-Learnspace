import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RecapChoice } from "#lib/utils/recap-period.ts";
import { validAcademicYear } from "./academic-fixtures.ts";
import { holidayItem } from "./holiday-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto: vi.fn() }));

const { holidays } = await import("#lib/stores/holidays.svelte.ts");
const { RecapPeriodState } = await import("#lib/stores/recap-period.svelte.ts");
const { defaultAttendanceDate } = await import("#lib/stores/attendance-day.svelte.ts");

const TODAY = "2026-11-02";

describe("period and day with holidays", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(`${TODAY}T03:00:00Z`));
  });

  afterEach(() => {
    holidays.reset();
    vi.useRealTimers();
  });

  const dayPeriod = () => {
    const period = new RecapPeriodState(() => undefined, RecapChoice.DAY);
    period.year = validAcademicYear();
    return period;
  };

  it("starts a single day on the last school day, not on a holiday", () => {
    holidays.set([holidayItem({ start_date: "2026-11-02", end_date: "2026-11-03" })]);

    const period = dayPeriod();

    expect(period.day).toBe("2026-10-30");
    expect(period.resolve()).toEqual({ range: { from: "2026-10-30", to: "2026-10-30" } });
  });

  it("follows the calendar once the holidays arrive", () => {
    const period = dayPeriod();
    expect(period.day).toBe(TODAY);

    holidays.set([holidayItem({ start_date: "2026-11-02", end_date: "2026-11-02" })]);

    expect(period.day).toBe("2026-10-30");
  });

  it("steps over a holiday with the arrows, and stops at today", async () => {
    holidays.set([holidayItem({ start_date: "2026-10-26", end_date: "2026-10-30" })]);
    const period = dayPeriod();
    period.anchor = "2026-10-23";

    expect(period.canGoForward).toBe(true);
    await period.shift(1);

    expect(period.day).toBe(TODAY);
    expect(period.canGoForward).toBe(false);
    await period.shift(-1);
    expect(period.day).toBe("2026-10-23");
  });

  it("shows the week of the last school day when today is a holiday, since this week has no school yet", () => {
    holidays.set([holidayItem({ start_date: "2026-11-02", end_date: "2026-11-02" })]);
    const period = new RecapPeriodState(() => undefined);
    period.year = validAcademicYear();

    expect(period.resolve()).toEqual({ range: { from: "2026-10-26", to: "2026-10-30" } });
  });

  it("makes the default attendance day the school day before a holiday", () => {
    expect(defaultAttendanceDate()).toBe(TODAY);

    holidays.set([holidayItem({ start_date: "2026-11-02", end_date: "2026-11-02" })]);

    expect(defaultAttendanceDate()).toBe("2026-10-30");
  });
});
