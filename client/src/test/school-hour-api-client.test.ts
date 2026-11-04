import { afterEach, describe, expect, it, vi } from "vitest";
import { LoadStatus } from "#lib/constants/academic.ts";
import { ApiPath, schoolHourPath } from "#lib/constants/api.ts";
import { Weekday } from "#lib/constants/school-hour.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { HOUR_ID, PRIMARY_UNIT, schoolHourItem } from "./school-hour-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto: vi.fn() }));

const { createSchoolHour, fetchSchoolHours, removeSchoolHour, updateSchoolHour } = await import("#lib/api/school-hour-api.ts");

const BODY = { unit_id: PRIMARY_UNIT.id, name: "Regular", start_time: "07:00", end_time: "15:00", days: [Weekday.MONDAY], start_date: null, end_date: null };
const ITEM = schoolHourPath(HOUR_ID);

afterEach(() => {
  vi.unstubAllGlobals();
});

const initOf = (fetch: ReturnType<typeof vi.fn>) => (fetch.mock.calls[0] as unknown as [string, RequestInit])[1];

describe("school hour paths", () => {
  it("point at the list and at one entry", () => {
    expect(ApiPath.SCHOOL_HOURS).toBe("/api/school-hours");
    expect(ITEM).toBe(`/api/school-hours/${HOUR_ID}`);
    expect(schoolHourPath("a b")).toBe("/api/school-hours/a%20b");
  });
});

describe("fetchSchoolHours", () => {
  it("returns the entries, checked against their shape", async () => {
    mockApi({ [ApiPath.SCHOOL_HOURS]: [ok([schoolHourItem()])] });
    expect(await fetchSchoolHours()).toEqual({ status: LoadStatus.OK, data: [schoolHourItem()] });
  });

  it("reports an answer that does not match as unavailable", async () => {
    mockApi({ [ApiPath.SCHOOL_HOURS]: [ok([{ ...schoolHourItem(), start_time: "7am" }])] });
    expect((await fetchSchoolHours()).status).toBe(LoadStatus.UNAVAILABLE);
  });

  it.each([
    [403, LoadStatus.FORBIDDEN],
    [404, LoadStatus.NOT_FOUND],
    [500, LoadStatus.UNAVAILABLE],
  ])("maps %i to %s", async (status, expected) => {
    mockApi({ [ApiPath.SCHOOL_HOURS]: [{ status, body: {} }] });
    expect((await fetchSchoolHours()).status).toBe(expected);
  });
});

describe("changes", () => {
  it("creates with POST and expects 201", async () => {
    const fetch = mockApi({ [ApiPath.SCHOOL_HOURS]: [{ status: 201, body: { data: schoolHourItem() } }] });

    const result = await createSchoolHour(BODY);

    expect(initOf(fetch).method).toBe("POST");
    expect(JSON.parse(String(initOf(fetch).body))).toEqual(BODY);
    expect(result).toEqual({ status: LoadStatus.OK, data: schoolHourItem() });
  });

  it("changes with PUT on the entry and removes with DELETE", async () => {
    const put = mockApi({ [ITEM]: [ok(schoolHourItem({ name: "Short" }))] });
    expect((await updateSchoolHour(HOUR_ID, BODY)).status).toBe(LoadStatus.OK);
    expect([String(put.mock.calls[0]![0]), initOf(put).method]).toEqual([ITEM, "PUT"]);

    const del = mockApi({ [ITEM]: [ok({ id: HOUR_ID })] });
    expect(await removeSchoolHour(HOUR_ID)).toEqual({ status: LoadStatus.OK, data: HOUR_ID });
    expect(initOf(del).method).toBe("DELETE");
  });

  it("carries the reason of a refusal and of a clash", async () => {
    mockApi({ [ApiPath.SCHOOL_HOURS]: [{ status: 400, body: { errors: "Bad" } }, { status: 409, body: { errors: "Overlaps" } }, { status: 403, body: {} }] });

    expect(await createSchoolHour(BODY)).toEqual({ status: LoadStatus.INVALID, message: "Bad" });
    expect(await createSchoolHour(BODY)).toEqual({ status: LoadStatus.CONFLICT, message: "Overlaps" });
    expect(await createSchoolHour(BODY)).toEqual({ status: LoadStatus.FORBIDDEN });
  });

  it("treats an answer without the expected body as unavailable", async () => {
    mockApi({ [ITEM]: [{ status: 200, body: { data: { nope: true } } }] });
    expect((await updateSchoolHour(HOUR_ID, BODY)).status).toBe(LoadStatus.UNAVAILABLE);
  });
});
