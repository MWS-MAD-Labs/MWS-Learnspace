import { afterAll, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { IepEvidenceStatus } from "../generated/prisma/client";
import { Permission } from "../permissions";
import { prismaClient } from "../lib/prisma";
import { IepPlanAutomationService } from "../service/iep-plan-automation-service";
import { IepWeekService } from "../service/iep-week-service";
import { parseIsoDate } from "../utils/date";
import { iepWorld, MANAGER, THIS_MONDAY, WRITER } from "./iep-world";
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

type Week = { id: string; month: string; week_number: number; start_date: string; end_date: string; days: number; closing: string[]; edited: boolean; locked: boolean };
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
  const november = async (cookie: string, number: number) => (await weeksOf(cookie)).find((week) => week.month === "2026-11" && week.week_number === number)!;
  const move = (id: string, cookie: string, body: Record<string, unknown>) => call<Week>("PUT", `/api/iep/weeks/${id}`, cookie, body);

  it("is for the person with the permission only", async () => {
    await IepWeekService.ensure(prismaClient, TODAY);
    const week = await november(await signIn(world.teacherOne, WRITER), 2);
    expect((await move(week.id, await signIn(world.teacherOne, WRITER), { start_date: "2026-11-10", end_date: "2026-11-15" })).status).toBe(403);
    expect((await move(week.id, await signIn(world.coordinator, MANAGER), { start_date: "2026-11-10", end_date: "2026-11-15" })).status).toBe(403);
  });

  it("keeps the dates inside the semester, in order, and clear of the weeks beside it", async () => {
    await IepWeekService.ensure(prismaClient, TODAY);
    const cookie = await signIn(world.coordinator, CALENDAR);
    const week = await november(cookie, 2);

    expect((await move(week.id, cookie, { start_date: "2026-11-16", end_date: "2026-11-10" })).status).toBe(400);
    expect((await move(week.id, cookie, { start_date: "2026-06-01", end_date: "2026-11-15" })).status).toBe(400);
    expect((await move(week.id, cookie, { start_date: "2026-11-09", end_date: "2026-11-17" })).status).toBe(409);
    expect((await move(week.id, cookie, { start_date: "11/09/2026", end_date: "2026-11-15" })).status).toBe(400);
    expect((await move(week.id, cookie, { start_date: "2026-11-09", end_date: "2026-11-15", extra: 1 })).status).toBe(400);
  });

  it("moves the plans of the week and their drafts of evidence with it", async () => {
    await IepPlanAutomationService.run(TODAY);
    const cookie = await signIn(world.coordinator, CALENDAR);
    const week = await november(cookie, 4);
    const plan = await prismaClient.iepPlan.findFirstOrThrow({ where: { student_id: world.id("ana"), period_start: dateOf("2026-11-23") }, select: { id: true } });
    const user = await prismaClient.user.findFirstOrThrow({ where: { central_person_id: world.teacherOne.sub } }).catch(async () => {
      await world.api.student("ana", await signIn(world.teacherOne, WRITER));
      return prismaClient.user.findFirstOrThrow({ where: { central_person_id: world.teacherOne.sub } });
    });
    await prismaClient.iepWeeklyEvidence.create({ data: { student_id: world.id("ana"), plan_id: plan.id, week_starting: dateOf("2026-11-23"), author_id: user.id } });

    const moved = await move(week.id, cookie, { start_date: "2026-11-23", end_date: "2026-11-29" });

    expect(moved.status).toBe(200);
    expect(moved.body.data).toMatchObject({ start_date: "2026-11-23", end_date: "2026-11-29", days: 7, edited: true });
    const after = await prismaClient.iepPlan.findUniqueOrThrow({ where: { id: plan.id }, select: { period_end: true, version: true } });
    expect(after.period_end.toISOString().slice(0, 10)).toBe("2026-11-29");
    expect(after.version).toBe(2);
    expect(await prismaClient.iepWeeklyEvidence.count({ where: { plan_id: plan.id, week_starting: dateOf("2026-11-23") } })).toBe(1);
  });

  it("is refused when a plan of the week has submitted evidence", async () => {
    await IepPlanAutomationService.run(TODAY);
    const cookie = await signIn(world.coordinator, CALENDAR);
    const week = await november(cookie, 3);
    const plan = await prismaClient.iepPlan.findFirstOrThrow({ where: { student_id: world.id("ana"), period_start: dateOf("2026-11-16") }, select: { id: true } });
    await world.api.student("ana", await signIn(world.teacherOne, WRITER));
    const user = await prismaClient.user.findFirstOrThrow({ where: { central_person_id: world.teacherOne.sub } });
    await prismaClient.iepWeeklyEvidence.create({ data: { student_id: world.id("ana"), plan_id: plan.id, week_starting: dateOf("2026-11-16"), author_id: user.id, status: IepEvidenceStatus.SUBMITTED, submitted_at: new Date() } });

    expect((await weeksOf(cookie)).find((entry) => entry.id === week.id)!.locked).toBe(true);
    expect((await move(week.id, cookie, { start_date: "2026-11-17", end_date: "2026-11-22" })).status).toBe(409);
  });

  it("is never made again by the job once a person moved it", async () => {
    await IepWeekService.ensure(prismaClient, TODAY);
    const cookie = await signIn(world.coordinator, CALENDAR);
    const week = await november(cookie, 2);
    await move(week.id, cookie, { start_date: "2026-11-10", end_date: "2026-11-15" });

    await IepWeekService.ensure(prismaClient, TODAY);

    const after = await november(cookie, 2);
    expect(after).toMatchObject({ start_date: "2026-11-10", edited: true });
    expect((await weeksOf(cookie)).filter((entry) => entry.month === "2026-11")).toHaveLength(4);
  });
});
