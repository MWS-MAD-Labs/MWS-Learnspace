import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { web } from "../application/web";
import { AuthErrorMessage } from "../constants/auth";
import { CacheKey, cacheKey } from "../constants/cache";
import { LIMITS } from "../constants/limits";
import { SchoolHourErrorMessage } from "../constants/school-hour";
import { Weekday } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import { redis } from "../lib/redis";
import type { SchoolHourResponse } from "../model/school-hour-model";
import { Permission } from "../permissions";
import { ClassSyncService } from "../service/class-sync-service";
import { centralId } from "./academic-fixtures";
import { centralClass, deleteAllTestData, syncTestYear } from "./class-fixtures";
import { FakeCentral, hubCookie } from "./fake-hub";
import { createPersonTracker, type TestPerson } from "./test-utils";

const people = createPersonTracker();
const manager = people.create("hours-manager");
const reader = people.create("hours-reader");

const ORIGIN = (process.env.CORS_ORIGINS ?? "http://localhost:5181").split(",")[0]!.trim();
const MANAGE = [Permission.USE, Permission.ATTENDANCE_READ, Permission.ATTENDANCE_MANAGE];
const URL = "/api/school-hours";
const WEEK = [Weekday.MONDAY, Weekday.TUESDAY, Weekday.WEDNESDAY, Weekday.THURSDAY, Weekday.FRIDAY];

let primary = "";
let secondary = "";

async function signIn(person: TestPerson, permissions: Permission[]) {
  await redis.del(cacheKey(CacheKey.AUTH_PRINCIPAL, person.sub));
  FakeCentral.grant(person.sub, { permissions });
  return hubCookie(person);
}

type Reply<T> = { status: number; body: { data?: T; errors?: string } };

async function call<T>(method: string, path: string, cookie?: string, body?: unknown): Promise<Reply<T>> {
  const res = await web.request(path, {
    method,
    headers: { ...(cookie ? { cookie } : {}), origin: ORIGIN, ...(body === undefined ? {} : { "content-type": "application/json" }) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: res.status, body: (await res.json()) as Reply<T>["body"] };
}

const entry = (overrides: Record<string, unknown> = {}) => ({
  unit_id: primary,
  name: "Regular",
  start_time: "07:30",
  end_time: "15:00",
  days: WEEK,
  start_date: null,
  end_date: null,
  ...overrides,
});

const add = async (overrides: Record<string, unknown> = {}) => call<SchoolHourResponse>("POST", URL, await signIn(manager, MANAGE), entry(overrides));
const ownRows = async () => prismaClient.schoolHour.findMany({ where: { unit_id: { in: [primary, secondary] } } });
const clear = () => prismaClient.schoolHour.deleteMany({ where: { unit_id: { in: [primary, secondary] } } });

describe("school hours", () => {
  beforeAll(async () => {
    await deleteAllTestData();
    await syncTestYear();
    FakeCentral.classes([
      centralClass("a"),
      centralClass("b", { unit_id: centralId("secondary"), unit_name: "Secondary", grade_id: centralId("grade-7"), grade_name: "Grade 7" }),
    ]);
    await ClassSyncService.syncClasses();
    primary = (await prismaClient.unit.findUniqueOrThrow({ where: { central_id: centralId("primary") } })).id;
    secondary = (await prismaClient.unit.findUniqueOrThrow({ where: { central_id: centralId("secondary") } })).id;
  });

  afterAll(async () => {
    FakeCentral.resetClasses();
    await deleteAllTestData();
    await people.cleanup();
  });

  describe("access", () => {
    it("returns 401 without a cookie", async () => {
      expect(await call("GET", URL)).toEqual({ status: 401, body: { errors: AuthErrorMessage.UNAUTHORIZED } });
    });

    it("lets anyone signed in read the list, for the clock", async () => {
      expect((await call("GET", URL, await signIn(reader, [Permission.USE]))).status).toBe(200);
    });

    it("keeps changes to attendance managers", async () => {
      for (const permissions of [[Permission.USE], [Permission.USE, Permission.ATTENDANCE_READ], [Permission.USE, Permission.OBSERVATION_MANAGE]]) {
        const cookie = await signIn(reader, permissions);
        expect((await call("POST", URL, cookie, entry())).status).toBe(403);
        expect((await call("PUT", `${URL}/${centralId("x")}`, cookie, entry())).status).toBe(403);
        expect((await call("DELETE", `${URL}/${centralId("x")}`, cookie)).status).toBe(403);
      }
      expect(await ownRows()).toEqual([]);
    });
  });

  describe("adding, changing and removing", () => {
    it("saves an entry and returns its unit, its times as HH:MM, its days and no dates", async () => {
      const res = await add();

      expect(res.status).toBe(201);
      expect(res.body.data).toMatchObject({
        name: "Regular",
        unit: { id: primary, name: "Primary" },
        start_time: "07:30",
        end_time: "15:00",
        days: WEEK,
        start_date: null,
        end_date: null,
      });
      const [row] = await ownRows();
      expect([row!.start_minute, row!.end_minute]).toEqual([450, 900]);
      await clear();
    });

    it("lists every unit, by unit name, with the regular schedule before a dated one", async () => {
      await add({ name: "Ramadan", start_date: "2027-03-01", end_date: "2027-03-30", days: [Weekday.MONDAY] });
      await add({ unit_id: secondary, name: "Secondary regular" });
      await add({ name: "Regular", days: [Weekday.MONDAY, Weekday.TUESDAY] });

      const list = (await call<SchoolHourResponse[]>("GET", URL, await signIn(reader, [Permission.USE]))).body.data!.filter((item) => [primary, secondary].includes(item.unit.id));

      expect(list.map((item) => item.name)).toEqual(["Regular", "Ramadan", "Secondary regular"]);
      await clear();
    });

    it("changes an entry and keeps it in the list once", async () => {
      const created = (await add()).body.data!;

      const res = await call<SchoolHourResponse>("PUT", `${URL}/${created.id}`, await signIn(manager, MANAGE), entry({ name: "Short day", end_time: "12:00", days: [Weekday.FRIDAY] }));

      expect([res.status, res.body.data!.id, res.body.data!.name, res.body.data!.end_time, res.body.data!.days]).toEqual([200, created.id, "Short day", "12:00", [Weekday.FRIDAY]]);
      expect(await ownRows()).toHaveLength(1);
      await clear();
    });

    it("removes an entry, and says so when it is gone", async () => {
      const created = (await add()).body.data!;
      const cookie = await signIn(manager, MANAGE);

      expect((await call("DELETE", `${URL}/${created.id}`, cookie)).body.data).toEqual({ id: created.id });
      expect((await call("DELETE", `${URL}/${created.id}`, cookie)).status).toBe(404);
      expect((await call("PUT", `${URL}/${created.id}`, cookie, entry())).status).toBe(404);
    });

    it("refuses an id that is not a uuid", async () => {
      const cookie = await signIn(manager, MANAGE);
      expect((await call("DELETE", `${URL}/not-an-id`, cookie)).status).toBe(400);
      expect((await call("PUT", `${URL}/not-an-id`, cookie, entry())).status).toBe(400);
    });

    it("refuses a unit that does not exist", async () => {
      const res = await add({ unit_id: "00000000-0000-4000-8000-000000000000" });
      expect([res.status, res.body.errors]).toEqual([404, SchoolHourErrorMessage.UNIT_NOT_FOUND]);
    });
  });

  describe("validation", () => {
    it.each([
      ["a time that is not HH:MM", { start_time: "7:30" }],
      ["a time past 23:59", { end_time: "24:00" }],
      ["minutes past 59", { end_time: "12:60" }],
      ["an end before the start", { start_time: "15:00", end_time: "07:30" }],
      ["an end equal to the start", { start_time: "07:30", end_time: "07:30" }],
      ["no days", { days: [] }],
      ["a repeated day", { days: [Weekday.MONDAY, Weekday.MONDAY] }],
      ["a weekend day", { days: ["SATURDAY"] }],
      ["only a start date", { start_date: "2027-03-01" }],
      ["only an end date", { end_date: "2027-03-30" }],
      ["an end date before the start date", { start_date: "2027-03-30", end_date: "2027-03-01" }],
      ["a date that is not real", { start_date: "2027-02-30", end_date: "2027-03-30" }],
      ["dates more than 366 days apart", { start_date: "2027-01-01", end_date: "2028-01-02" }],
      ["an empty name", { name: "  " }],
      ["a name that is too long", { name: "x".repeat(LIMITS.SCHOOL_HOUR_NAME_MAX + 1) }],
      ["a unit that is not a uuid", { unit_id: "primary" }],
      ["a field it does not know", { color: "red" }],
    ])("refuses %s", async (_label, overrides) => {
      const res = await add(overrides);
      expect(res.status).toBe(400);
      expect(await ownRows()).toEqual([]);
    });

    it("accepts 366 days exactly, the last minute of the day, and a name at its limit", async () => {
      const res = await add({ name: "x".repeat(LIMITS.SCHOOL_HOUR_NAME_MAX), start_time: "00:00", end_time: "23:59", start_date: "2027-01-01", end_date: "2028-01-01" });
      expect([res.status, res.body.data!.start_time, res.body.data!.end_time]).toEqual([201, "00:00", "23:59"]);
      await clear();
    });

    it("refuses a body that is not JSON", async () => {
      const res = await web.request(URL, { method: "POST", headers: { cookie: await signIn(manager, MANAGE), origin: ORIGIN, "content-type": "application/json" }, body: "{nope" });
      expect(res.status).toBe(400);
    });
  });

  describe("overlaps", () => {
    it("refuses a second regular schedule that shares a day", async () => {
      await add({ days: [Weekday.MONDAY, Weekday.TUESDAY] });

      const res = await add({ name: "Other", days: [Weekday.TUESDAY, Weekday.WEDNESDAY] });

      expect([res.status, res.body.errors]).toEqual([409, SchoolHourErrorMessage.OVERLAPS_REGULAR]);
      await clear();
    });

    it("lets regular schedules of one unit share no day, and of two units share every day", async () => {
      expect((await add({ days: [Weekday.MONDAY, Weekday.TUESDAY] })).status).toBe(201);
      expect((await add({ name: "Friday", days: [Weekday.FRIDAY] })).status).toBe(201);
      expect((await add({ unit_id: secondary, days: [Weekday.MONDAY] })).status).toBe(201);
      await clear();
    });

    it("lets a dated schedule replace a regular one on the same days", async () => {
      await add();

      const res = await add({ name: "Ramadan", start_time: "08:00", end_time: "13:00", start_date: "2027-03-01", end_date: "2027-03-30" });

      expect(res.status).toBe(201);
      await clear();
    });

    it("refuses two dated schedules that cross on a shared day", async () => {
      await add({ name: "First", start_date: "2027-03-01", end_date: "2027-03-30" });

      const res = await add({ name: "Second", start_date: "2027-03-30", end_date: "2027-04-10" });

      expect([res.status, res.body.errors]).toEqual([409, SchoolHourErrorMessage.OVERLAPS_DATED]);
      await clear();
    });

    it("lets dated schedules touch when their dates or their days are apart", async () => {
      await add({ name: "First", days: [Weekday.MONDAY], start_date: "2027-03-01", end_date: "2027-03-30" });

      expect((await add({ name: "Same dates other days", days: [Weekday.FRIDAY], start_date: "2027-03-01", end_date: "2027-03-30" })).status).toBe(201);
      expect((await add({ name: "Next day", days: [Weekday.MONDAY], start_date: "2027-03-31", end_date: "2027-04-30" })).status).toBe(201);
      expect((await add({ name: "Day before", days: [Weekday.MONDAY], start_date: "2027-02-01", end_date: "2027-02-28" })).status).toBe(201);
      await clear();
    });

    it("does not count an entry against itself when it is changed", async () => {
      const created = (await add()).body.data!;

      const res = await call("PUT", `${URL}/${created.id}`, await signIn(manager, MANAGE), entry({ end_time: "14:00" }));

      expect(res.status).toBe(200);
      await clear();
    });

    it("refuses a change that makes an entry clash with another", async () => {
      await add({ days: [Weekday.MONDAY] });
      const other = (await add({ name: "Tuesday", days: [Weekday.TUESDAY] })).body.data!;

      const res = await call("PUT", `${URL}/${other.id}`, await signIn(manager, MANAGE), entry({ name: "Tuesday", days: [Weekday.MONDAY, Weekday.TUESDAY] }));

      expect([res.status, res.body.errors]).toEqual([409, SchoolHourErrorMessage.OVERLAPS_REGULAR]);
      expect((await ownRows()).find((row) => row.id === other.id)!.days).toEqual([Weekday.TUESDAY]);
      await clear();
    });

    it("lets only one of two simultaneous regular schedules in", async () => {
      const cookie = await signIn(manager, MANAGE);

      // Repeated: which of the two loses, and whether at a read or at COMMIT, changes from run to run.
      for (let round = 0; round < 10; round++) {
        const results = await Promise.all([call("POST", URL, cookie, entry({ name: "A" })), call("POST", URL, cookie, entry({ name: "B" }))]);

        expect(results.map((result) => result.status).sort()).toEqual([201, 409]);
        expect(await ownRows()).toHaveLength(1);
        await clear();
      }
    });
  });
});
