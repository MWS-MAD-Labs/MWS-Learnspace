import { afterAll, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { IEP_REVIEW_KIND } from "../constants/iep-narrative";
import { approvePlanIep, approveWeek, goalsByStatement, samplePlanIep, semesterOn, sentWeek, weeksOf, writePlanIep, yearPlanOf, type SeedWeek } from "../dev-stack/iep-seed-flow";
import { IepNarrativeStatus, IepReportStatus, IepReportType } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import { IepCoverageService } from "../service/iep-coverage-service";
import { parseIsoDate } from "../utils/date";
import { iepWorld, MANAGER, PRIMARY, TEST_TODAY, WRITER } from "./iep-world";

// What a report over several weeks waits for, in the plan of a year.
const world = iepWorld("wait", { programs: false });
let teacher: AuthPrincipal;
let coordinator: AuthPrincipal;
const clearPhases = () => prismaClient.unitReviewPhase.deleteMany({ where: { unit: { central_id: PRIMARY } } });

beforeAll(async () => {
  await world.setup();
  teacher = await world.principal(world.teacherOne, WRITER);
  coordinator = await world.principal(world.coordinator, MANAGER);
});
beforeEach(async () => {
  await clearPhases();
  await world.reset();
});
afterAll(async () => {
  await clearPhases();
  await world.teardown();
});

// Ana with a Plan IEP approved as September began; `send` writes a week and sends it to the coordinator.
async function september() {
  const studentId = world.id("ana");
  const semester = await semesterOn(TEST_TODAY);
  const plan = await yearPlanOf(studentId, semester, TEST_TODAY);
  const weeks = await weeksOf(semester, plan, TEST_TODAY);
  const inMonth = (month: string) => weeks.filter((week) => week.month === month);
  const program = await writePlanIep({ studentId, semester, content: await samplePlanIep("Ana", undefined, studentId), teacher });
  await approvePlanIep({ program, openedOn: inMonth("2026-09")[0]!.start, parent: "Ibu Ana", teacher, coordinator });
  const [goalId] = [...(await goalsByStatement(plan.id, program.id, teacher)).values()];
  const send = (week: SeedWeek) =>
    sentWeek({
      planId: plan.id,
      week,
      work: [{ goalId: goalId!, score: 3, reached: false, strategy: ["Picture cards"], outcome: "Reads with one prompt" }],
      words: { strengths: "Eager", challenges: "Noise", special_note: null, home: ["Read together"] },
      month: { narrative: "A good month", recommendations: ["Keep reading"] },
      photo: 0,
      teacher,
    });
  const approve = (week: SeedWeek) => approveWeek(plan.id, week, coordinator);
  const waits = (from: string, to: string) => IepCoverageService.weeksWaitedFor(studentId, parseIsoDate(from), parseIsoDate(to));
  const months = () => IepCoverageService.monthsWaitedFor(studentId, parseIsoDate(semester.start), parseIsoDate("2026-09-30"));
  const monthly = () => prismaClient.iepReport.findFirstOrThrow({ where: { student_id: studentId, report_type: IepReportType.MONTHLY, period_start: { gte: parseIsoDate("2026-09-01"), lt: parseIsoDate("2026-10-01") } }, include: { narrative: true } });
  return { semester, inMonth, send, approve, waits, months, monthly };
}

describe("what a summary waits for in the plan of a year", () => {
  it("waits for the weeks of its own days only", async () => {
    const { semester, inMonth, send, approve, waits } = await september();
    const [skipped, ...written] = inMonth("2026-09");
    for (const week of written) {
      await send(week);
      await approve(week);
    }

    expect(await waits("2026-09-01", "2026-09-30")).toEqual([skipped!.start]);
    // The mid semester report does not wait for October and November, which began too.
    expect(await waits(semester.start, "2026-09-30")).toEqual([skipped!.start]);
    // A month that is not the first of the plan waits for its own weeks.
    expect(await waits("2026-10-01", "2026-10-31")).toEqual(inMonth("2026-10").map((week) => week.start));
    // The weeks before the Plan IEP was approved are not asked for.
    expect(await waits("2026-07-13", "2026-08-31")).toEqual([]);
  }, 30_000);

  it("holds the mid semester report until each of its months is approved", async () => {
    const { inMonth, send, approve, months, monthly } = await september();
    expect(await months()).toEqual([]);
    const [week] = inMonth("2026-09");
    const [october] = inMonth("2026-10");
    await send(week!);
    await approve(week!);
    await send(october!);
    await approve(october!);
    // An approved month elsewhere in the plan does not stand for September.
    await prismaClient.iepReport.updateMany({ where: { student_id: world.id("ana"), report_type: IepReportType.MONTHLY, period_start: { gte: parseIsoDate("2026-10-01") } }, data: { status: IepReportStatus.APPROVED } });
    expect(await months()).toEqual(["2026-09"]);
    await prismaClient.iepReport.update({ where: { id: (await monthly()).id }, data: { status: IepReportStatus.APPROVED } });
    expect(await months()).toEqual([]);
  }, 30_000);

  it("sends the monthly report by itself when the last week was approved before another", async () => {
    const unit = await prismaClient.unit.findFirstOrThrow({ where: { central_id: PRIMARY }, select: { id: true } });
    await prismaClient.unitReviewPhase.create({ data: { unit_id: unit.id, kind: IEP_REVIEW_KIND[IepReportType.MONTHLY], position: 0, updated_by_id: teacher.user.id, reviewers: { create: { user_id: coordinator.user.id } } } });
    const { inMonth, send, approve, monthly } = await september();
    const weeks = inMonth("2026-09");
    for (const week of weeks) await send(week);
    const [first, ...others] = weeks;
    for (const week of others.toReversed()) await approve(week);
    expect((await monthly()).narrative?.status).toBe(IepNarrativeStatus.DRAFT);

    await approve(first!);
    expect((await monthly()).narrative?.status).toBe(IepNarrativeStatus.EDITOR_REVIEW);
  }, 30_000);
});
