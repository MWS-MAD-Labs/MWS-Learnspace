import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiPath } from "#lib/constants/api.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { holidayItem } from "./holiday-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto: vi.fn() }));

const { holidays } = await import("#lib/stores/holidays.svelte.ts");

afterEach(() => {
  holidays.reset();
  vi.unstubAllGlobals();
});

describe("holiday calendar", () => {
  it("knows which days are holidays, from the first day to the last", () => {
    holidays.set([holidayItem({ start_date: "2026-11-02", end_date: "2026-11-04" })]);

    expect(["2026-11-01", "2026-11-05"].map(holidays.isHoliday)).toEqual([false, false]);
    expect(["2026-11-02", "2026-11-03", "2026-11-04"].map(holidays.isHoliday)).toEqual([true, true, true]);
  });

  it("names the holiday a day falls in", () => {
    holidays.set([holidayItem({ name: "Idul Fitri", start_date: "2026-11-02", end_date: "2026-11-03" })]);

    expect(holidays.nameOn("2026-11-03")).toBe("Idul Fitri");
    expect(holidays.nameOn("2026-11-04")).toBeNull();
  });

  it("loads once, however many pages ask", async () => {
    const fetch = mockApi({ [ApiPath.SCHOOL_HOLIDAYS]: [ok([holidayItem()])] });

    await Promise.all([holidays.ensureLoaded(), holidays.ensureLoaded()]);
    await holidays.ensureLoaded();

    expect(fetch).toHaveBeenCalledTimes(1);
    expect(holidays.loaded).toBe(true);
    expect(holidays.items).toHaveLength(1);
  });

  it("is loaded, with no holidays, when the list can not be fetched", async () => {
    mockApi({ [ApiPath.SCHOOL_HOLIDAYS]: [{ status: 500, body: {} }] });

    await holidays.ensureLoaded();

    expect(holidays.loaded).toBe(true);
    expect(holidays.items).toEqual([]);
  });

  it("follows a list the manager changed, without another request", () => {
    const fetch = mockApi({});
    holidays.set([holidayItem()]);

    expect(holidays.loaded).toBe(true);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("starts empty again after a reset", () => {
    holidays.set([holidayItem()]);

    holidays.reset();

    expect(holidays.loaded).toBe(false);
    expect(holidays.isHoliday("2026-11-02")).toBe(false);
  });
});
