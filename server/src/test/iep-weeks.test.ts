import { afterAll, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { IepEvidenceStatus } from "../generated/prisma/client";
import { Permission } from "../permissions";
import { prismaClient } from "../lib/prisma";
import { IepWeekService } from "../service/iep-week-service";
import { addDays, parseIsoDate } from "../utils/date";
import { iepWorld, MANAGER, prepareLegacyPlans, THIS_MONDAY, WRITER } from "./iep-world";
import { TEST_RUN_ID } from "./test-utils";

const world = iepWorld("wk");
const { call, signIn } = world;
const CALENDAR = [Permission.USE, Permission.IEP_READ, Permission.IEP_CALENDAR];
const TODAY = THIS_MONDAY;

beforeAll(() => world.setup());
afterAll(async () => {
  await prismaClient.iepWeek.deleteMany();
  await world.teardown();
});
beforeEach(async () => {
  await world.reset();
  await prismaClient.iepWeek.deleteMany();
});

type Week = { id: string; month: string; week_number: number; start_date: string; end_date: string; days: number; closing: string[]; edited: boolean; locked: boolean; started: boolean };
// The first semester of the test year: other semesters in the database belong to other runs.
const firstSemesterId = async () => (await prismaClient.semester.findFirstOrThrow({ where: { central_id: { startsWith: TEST_RUN_ID }, position: 1 } })).id;
const weeksOf = async (cookie: string) => (await call<{ items: Week[] }>("GET", `/api/iep/weeks?semester_id=${await firstSemesterId()}`, cookie)).body.data!.items;
const dateOf = (iso: string) => parseIsoDate(iso);

describe("the weeks the plans follow", () => {
  it("are made from the semesters, four a month, and again changes nothing", async () => {
    const first = await IepWeekService.ensure(prismaClient, TODAY);
    const second = await IepWeekService.ensure(prismaClient, TODAY);
    const items = await weeksOf(await signIn(world.teacherOne, WRITER));

    expect(first).toBeGreaterThan(20);
    expect(second).toBe(0);
    const november = items.filter((week) => week.month === "2026-11");
    expect(november.map((week) => [week.week_number, week.start_date, week.end_date, week.days])).toEqual([
      [1, "2026-11-01", "2026-11-08", 8],
      [2, "2026-11-09", "2026-11-15", 7],
      [3, "2026-11-16", "2026-11-22", 7],
      [4, "2026-11-23", "2026-11-30", 8],
    ]);
    expect(november[3]!.closing).toEqual(["MONTH"]);
    expect(items.every((week) => !week.edited)).toBe(true);
  });

  it("can be filtered by semester", async () => {
    await IepWeekService.ensure(prismaClient, TODAY);
    const items = await weeksOf(await signIn(world.teacherOne, WRITER));
    expect(items[0]!.start_date).toBe("2026-07-13");
    expect(items.every((week) => week.start_date <= "2026-12-18")).toBe(true);
  });
});

describe("moving the dates of a week", () => {
  const move = (id: string, cookie: string, body: Record<string, unknown>) => call<Week>("PUT", `/api/iep/weeks/${id}`, cookie, body);
  // Three weeks in a row that have not started by the clock, the one before them started or not: the tests move the middle one.
  const trio = async (cookie: string) => {
    await IepWeekService.ensure(prismaClient, TODAY);
    const items = await weeksOf(cookie);
    const first = items.findIndex((week) => !week.started);
    const [before, week, after] = [items[first]!, items[first + 1]!, items[first + 2]!];
    return { items, before, week, after, started: items[first - 1]! };
  };
  const teacher = async () => {
    await world.api.student("ana", await signIn(world.teacherOne, WRITER));
    return prismaClient.user.findFirstOrThrow({ where: { central_person_id: world.teacherOne.sub } });
  };
  const planOf = (start: string) => prismaClient.iepPlan.findFirstOrThrow({ where: { student_id: world.id("ana"), period_start: dateOf(start) }, select: { id: true, period_start: true, period_end: true } });
  const iso = (date: Date) => date.toISOString().slice(0, 10);

  it("is for the person with the permission only", async () => {
    const { week } = await trio(await signIn(world.coordinator, CALENDAR));
    const body = { start_date: week.start_date, end_date: week.end_date };
    expect((await move(week.id, await signIn(world.teacherOne, WRITER), body)).status).toBe(403);
    expect((await move(week.id, await signIn(world.coordinator, MANAGER), body)).status).toBe(403);
  });

  it("keeps a week that has started as it is", async () => {
    const cookie = await signIn(world.coordinator, CALENDAR);
    const { started } = await trio(cookie);
    expect(started.started).toBe(true);
    const response = await move(started.id, cookie, { start_date: started.start_date, end_date: addDays(started.end_date, -1) });
    expect(response.status).toBe(409);
  });

  it("refuses dates out of order, outside the semester, and a first day today or before", async () => {
    const cookie = await signIn(world.coordinator, CALENDAR);
    const { week } = await trio(cookie);

    expect((await move(week.id, cookie, { start_date: week.end_date, end_date: week.start_date })).status).toBe(400);
    expect((await move(week.id, cookie, { start_date: "2026-06-01", end_date: week.end_date })).status).toBe(400);
    expect((await move(week.id, cookie, { start_date: "11/09/2026", end_date: week.end_date })).status).toBe(400);
    expect((await move(week.id, cookie, { start_date: week.start_date, end_date: week.end_date, extra: 1 })).status).toBe(400);
    expect((await move(week.id, cookie, { start_date: THIS_MONDAY, end_date: week.end_date })).status).toBe(400);
  });

  it("moves the day after it with a new last day, so no day is left out or in two weeks", async () => {
    const cookie = await signIn(world.coordinator, CALENDAR);
    const { week, after } = await trio(cookie);

    const response = await move(week.id, cookie, { start_date: week.start_date, end_date: addDays(week.end_date, 1) });

    expect(response.status).toBe(200);
    const items = await weeksOf(cookie);
    expect(items.find((entry) => entry.id === week.id)).toMatchObject({ end_date: addDays(week.end_date, 1), edited: true });
    expect(items.find((entry) => entry.id === after.id)).toMatchObject({ start_date: addDays(after.start_date, 1), end_date: after.end_date, edited: true });
    items.slice(1).forEach((entry, index) => expect(entry.start_date).toBe(addDays(items[index]!.end_date, 1)));
  });

  it("moves the day before it with a new first day", async () => {
    const cookie = await signIn(world.coordinator, CALENDAR);
    const { before, week } = await trio(cookie);

    const response = await move(week.id, cookie, { start_date: addDays(week.start_date, 1), end_date: week.end_date });

    expect(response.status).toBe(200);
    const items = await weeksOf(cookie);
    expect(items.find((entry) => entry.id === before.id)).toMatchObject({ end_date: week.start_date });
    expect(items.find((entry) => entry.id === week.id)).toMatchObject({ start_date: addDays(week.start_date, 1) });
  });

  it("is refused when the week beside it has started, is the edge of the semester, or would be left empty", async () => {
    const cookie = await signIn(world.coordinator, CALENDAR);
    const { items, before, after } = await trio(cookie);
    const last = items.at(-1)!;

    // The first week not started has a week that started before it.
    expect((await move(before.id, cookie, { start_date: addDays(before.start_date, 1), end_date: before.end_date })).status).toBe(409);
    expect((await move(last.id, cookie, { start_date: last.start_date, end_date: addDays(last.end_date, -1) })).status).toBe(409);
    expect((await move(after.id, cookie, { start_date: after.start_date, end_date: after.end_date })).status).toBe(200);
    const week = items[items.findIndex((entry) => entry.id === before.id) + 1]!;
    expect((await move(week.id, cookie, { start_date: week.start_date, end_date: after.end_date })).status).toBe(409);
  });

  it("is refused when the week beside it has submitted evidence", async () => {
    const cookie = await signIn(world.coordinator, CALENDAR);
    const { week, after } = await trio(cookie);
    // The plans of the weeks that move are plans of a week, as the system made them before the plan of the year.
    await prepareLegacyPlans(world.id("ana"), [week, after].map((entry) => ({ start: entry.start_date, end: entry.end_date })));
    const user = await teacher();
    const plan = await planOf(after.start_date);
    await prismaClient.iepWeeklyEvidence.create({ data: { student_id: world.id("ana"), plan_id: plan.id, week_starting: dateOf(after.start_date), author_id: user.id, status: IepEvidenceStatus.SUBMITTED, submitted_at: new Date() } });

    expect((await weeksOf(cookie)).find((entry) => entry.id === after.id)!.locked).toBe(true);
    expect((await move(week.id, cookie, { start_date: week.start_date, end_date: addDays(week.end_date, 1) })).status).toBe(409);
    expect((await move(after.id, cookie, { start_date: addDays(after.start_date, 1), end_date: after.end_date })).status).toBe(409);
  });

  it("moves the plans of the weeks that moved, with their drafts of evidence", async () => {
    const cookie = await signIn(world.coordinator, CALENDAR);
    const { week, after } = await trio(cookie);
    // The plans of the weeks that move are plans of a week, as the system made them before the plan of the year.
    await prepareLegacyPlans(world.id("ana"), [week, after].map((entry) => ({ start: entry.start_date, end: entry.end_date })));
    const user = await teacher();
    const plan = await planOf(after.start_date);
    await prismaClient.iepWeeklyEvidence.create({ data: { student_id: world.id("ana"), plan_id: plan.id, week_starting: dateOf(after.start_date), author_id: user.id } });

    const response = await move(week.id, cookie, { start_date: week.start_date, end_date: addDays(week.end_date, 1) });

    expect(response.status).toBe(200);
    const moved = await prismaClient.iepPlan.findUniqueOrThrow({ where: { id: plan.id }, select: { period_start: true, period_end: true, version: true } });
    expect(iso(moved.period_start)).toBe(addDays(after.start_date, 1));
    expect(moved.version).toBe(2);
    expect(await prismaClient.iepWeeklyEvidence.count({ where: { plan_id: plan.id, week_starting: dateOf(addDays(after.start_date, 1)) } })).toBe(1);
    expect(iso((await planOf(addDays(week.start_date, 0))).period_end)).toBe(addDays(week.end_date, 1));
  });

  it("is never made again by the job once a person moved it", async () => {
    const cookie = await signIn(world.coordinator, CALENDAR);
    const { items: before, week } = await trio(cookie);
    const count = before.filter((entry) => entry.month === week.month).length;
    await move(week.id, cookie, { start_date: week.start_date, end_date: addDays(week.end_date, 1) });

    await IepWeekService.ensure(prismaClient, TODAY);

    const items = await weeksOf(cookie);
    expect(items.find((entry) => entry.id === week.id)).toMatchObject({ end_date: addDays(week.end_date, 1), edited: true });
    expect(items.filter((entry) => entry.month === week.month)).toHaveLength(count);
  });
});
