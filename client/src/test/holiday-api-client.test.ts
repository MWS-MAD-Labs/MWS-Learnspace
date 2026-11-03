import { afterEach, describe, expect, it, vi } from "vitest";
import { LoadStatus } from "#lib/constants/academic.ts";
import { ApiPath, holidayPath } from "#lib/constants/api.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { HOLIDAY_ID, holidayItem } from "./holiday-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto: vi.fn() }));

const { createHoliday, fetchHolidays, removeHoliday, updateHoliday } = await import("#lib/api/holiday-api.ts");

const BODY = { name: "Idul Fitri", start_date: "2026-11-02", end_date: "2026-11-04" };
const ITEM_PATH = holidayPath(HOLIDAY_ID);

afterEach(() => {
  vi.unstubAllGlobals();
});

// The request options of the first call.
const initOf = (fetch: ReturnType<typeof vi.fn>) => (fetch.mock.calls[0] as unknown as [string, RequestInit])[1];

describe("holiday paths", () => {
  it("point at the list and at one holiday", () => {
    expect(ApiPath.SCHOOL_HOLIDAYS).toBe("/api/school-holidays");
    expect(ITEM_PATH).toBe(`/api/school-holidays/${HOLIDAY_ID}`);
    expect(holidayPath("a b")).toBe("/api/school-holidays/a%20b");
  });
});

describe("fetchHolidays", () => {
  it("returns the list", async () => {
    mockApi({ [ApiPath.SCHOOL_HOLIDAYS]: [ok([holidayItem()])] });

    expect(await fetchHolidays()).toEqual({ status: LoadStatus.OK, data: [holidayItem()] });
  });

  it.each([
    ["a name over the limit", [holidayItem({ name: "N".repeat(LIMITS.HOLIDAY_NAME_MAX + 1) })]],
    ["an empty name", [holidayItem({ name: "" })]],
    ["an id that is not a uuid", [holidayItem({ id: "x" })]],
    ["more holidays than a year can hold", Array.from({ length: LIMITS.HOLIDAYS_MAX + 1 }, () => holidayItem())],
  ])("treats %s as unavailable", async (_, data) => {
    mockApi({ [ApiPath.SCHOOL_HOLIDAYS]: [ok(data)] });

    expect((await fetchHolidays()).status).toBe(LoadStatus.UNAVAILABLE);
  });

  it.each([
    [403, LoadStatus.FORBIDDEN],
    [500, LoadStatus.UNAVAILABLE],
  ])("maps %i", async (status, expected) => {
    mockApi({ [ApiPath.SCHOOL_HOLIDAYS]: [{ status, body: {} }] });

    expect((await fetchHolidays()).status).toBe(expected);
  });
});

describe("createHoliday", () => {
  it("sends the body and returns the new holiday", async () => {
    const fetch = mockApi({ [ApiPath.SCHOOL_HOLIDAYS]: [{ status: 201, body: { data: holidayItem() } }] });

    expect(await createHoliday(BODY)).toEqual({ status: LoadStatus.OK, data: holidayItem() });
    expect(initOf(fetch).method).toBe("POST");
    expect(JSON.parse(String(initOf(fetch).body))).toEqual(BODY);
  });

  it("gives the reason of a refusal, as invalid for a bad body and as conflict for a clash", async () => {
    mockApi({ [ApiPath.SCHOOL_HOLIDAYS]: [{ status: 400, body: { errors: "A holiday must include at least one school day" } }] });
    expect(await createHoliday(BODY)).toEqual({ status: LoadStatus.INVALID, message: "A holiday must include at least one school day" });

    mockApi({ [ApiPath.SCHOOL_HOLIDAYS]: [{ status: 409, body: { errors: "This holiday overlaps another holiday" } }] });
    expect(await createHoliday(BODY)).toEqual({ status: LoadStatus.CONFLICT, message: "This holiday overlaps another holiday" });
  });

  it("is unavailable when a refusal has no reason, or when the answer is not a holiday", async () => {
    mockApi({ [ApiPath.SCHOOL_HOLIDAYS]: [{ status: 409, body: {} }] });
    expect((await createHoliday(BODY)).status).toBe(LoadStatus.UNAVAILABLE);

    mockApi({ [ApiPath.SCHOOL_HOLIDAYS]: [{ status: 201, body: { data: { id: "x" } } }] });
    expect((await createHoliday(BODY)).status).toBe(LoadStatus.UNAVAILABLE);
  });

  it("maps access errors", async () => {
    mockApi({ [ApiPath.SCHOOL_HOLIDAYS]: [{ status: 403, body: { errors: "Access denied" } }] });

    expect((await createHoliday(BODY)).status).toBe(LoadStatus.FORBIDDEN);
  });
});

describe("updateHoliday", () => {
  it("puts the body to the holiday and returns it", async () => {
    const fetch = mockApi({ [ITEM_PATH]: [ok(holidayItem({ name: "Renamed" }))] });

    expect(await updateHoliday(HOLIDAY_ID, BODY)).toEqual({ status: LoadStatus.OK, data: holidayItem({ name: "Renamed" }) });
    expect(initOf(fetch).method).toBe("PUT");
  });

  it("says when the holiday is gone, and gives the reason of a clash", async () => {
    mockApi({ [ITEM_PATH]: [{ status: 404, body: { errors: "Holiday not found" } }] });
    expect((await updateHoliday(HOLIDAY_ID, BODY)).status).toBe(LoadStatus.NOT_FOUND);

    mockApi({ [ITEM_PATH]: [{ status: 409, body: { errors: "This holiday overlaps another holiday" } }] });
    expect(await updateHoliday(HOLIDAY_ID, BODY)).toMatchObject({ status: LoadStatus.CONFLICT });
  });
});

describe("removeHoliday", () => {
  it("deletes it and returns its id", async () => {
    const fetch = mockApi({ [ITEM_PATH]: [ok({ id: HOLIDAY_ID })] });

    expect(await removeHoliday(HOLIDAY_ID)).toEqual({ status: LoadStatus.OK, data: HOLIDAY_ID });
    expect(initOf(fetch).method).toBe("DELETE");
  });

  it.each([
    [404, LoadStatus.NOT_FOUND],
    [403, LoadStatus.FORBIDDEN],
    [500, LoadStatus.UNAVAILABLE],
  ])("maps %i", async (status, expected) => {
    mockApi({ [ITEM_PATH]: [{ status, body: {} }] });

    expect((await removeHoliday(HOLIDAY_ID)).status).toBe(expected);
  });
});
