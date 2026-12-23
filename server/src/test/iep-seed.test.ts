import { afterAll, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import type { HubSessionClaims } from "mws-central-auth/server";
import { IepProgramSection } from "../constants/iep-program";
import { semesterOn } from "../dev-stack/iep-seed-flow";
import { resetIepOfStudent, seedIepFull } from "../dev-stack/seed-iep-full";
import { refreshIepMonthText, seedIepMonth } from "../dev-stack/seed-iep-month";
import { seedIep, seedPlanIepDraft } from "../dev-stack/seed-iep";
import { IepDeliveryState, IepEvidenceReview, IepEvidenceStatus, IepGoalStatus, IepReadiness, IepReportStatus, IepReportType } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import type { Permission } from "../permissions";
import { UserService } from "../service/user-service";
import { addDays, formatIsoDate } from "../utils/date";
import { DIRECTOR, iepWorld, MANAGER, PRIMARY, TEST_TODAY, WRITER } from "./iep-world";
import type { TestPerson } from "./test-utils";

const world = iepWorld("seed", { programs: false });
let teacher: AuthPrincipal;
let coordinator: AuthPrincipal;
let director: AuthPrincipal;

// A person as the seeds have them: a user of Learnspace with no Hub cookie.
async function principal(person: TestPerson, permissions: Permission[]): Promise<AuthPrincipal> {
  await world.signIn(person, permissions);
  const user = await UserService.upsertFromHub({ personId: person.sub, email: person.email, fullName: person.email, role: "Staff", permissions, entitlementVersion: 1, unitCentralId: PRIMARY });
  const claims = { iss: "mws-hub", aud: "mws-apps", sub: person.sub, email: person.email, source: "employee", tags: [], sid: person.sub, jti: person.sub, iat: 0, exp: 0 } satisfies HubSessionClaims;
  return { user, claims };
}

// The seeds set the review phases of the unit when it has none.
const clearPhases = () => prismaClient.unitReviewPhase.deleteMany({ where: { unit: { central_id: PRIMARY } } });

beforeAll(async () => {
  await world.setup();
  teacher = await principal(world.teacherOne, WRITER);
  coordinator = await principal(world.coordinator, MANAGER);
  director = await principal(world.director, DIRECTOR);
});
beforeEach(async () => {
  await clearPhases();
  await world.reset();
});
afterAll(async () => {
  await clearPhases();
  await world.teardown();
});

const evidenceOf = (studentId: string) => prismaClient.iepWeeklyEvidence.findMany({ where: { student_id: studentId }, orderBy: { week_starting: "asc" }, include: { attachments: true, entries: true } });
const reportsOf = (studentId: string, report_type: IepReportType) => prismaClient.iepReport.findMany({ where: { student_id: studentId, report_type }, orderBy: { period_start: "asc" } });

describe("the sample IEP of uat:seed", () => {
  it("has an approved Plan IEP, four approved weeks and a draft of the week that runs", async () => {
    const result = await seedIep({ today: TEST_TODAY, studentId: world.id("ana"), teacher, coordinator });

    expect(result).toEqual({ evidenceWeeks: 5, reports: 4 });
    const plan = await prismaClient.iepPlan.findFirstOrThrow({ where: { student_id: world.id("ana") }, include: { goals: true } });
    expect(plan.readiness).toBe(IepReadiness.READY);
    expect(plan.goals).toHaveLength(6);
    expect(plan.goals.filter((goal) => goal.status === IepGoalStatus.ACHIEVED)).toHaveLength(1);
    const weeks = await evidenceOf(world.id("ana"));
    expect(weeks.map((week) => [week.status, week.review_status, week.entries.length])).toEqual([
      ...[2, 2, 2, 1].map((entries) => [IepEvidenceStatus.SUBMITTED, IepEvidenceReview.APPROVED, entries]),
      [IepEvidenceStatus.DRAFT, weeks[4]!.review_status, 1],
    ]);
    const program = await prismaClient.iepProgram.findFirstOrThrow({ where: { student_id: world.id("ana") } });
    expect(formatIsoDate(program.approved_at!)).toBe(formatIsoDate(weeks[0]!.week_starting));
  }, 60_000);

  it("leaves the second student a Plan IEP that is still being written", async () => {
    await seedPlanIepDraft({ today: TEST_TODAY, studentId: world.id("ana"), teacher });

    const program = await prismaClient.iepProgram.findFirstOrThrow({ where: { student_id: world.id("ana") } });
    expect(program.status).toBe("DRAFT");
    expect(program.done_sections).toEqual([IepProgramSection.IDENTITY, IepProgramSection.PERFORMANCE, IepProgramSection.SERVICES, IepProgramSection.GOALS]);
  }, 60_000);

  it("takes the semester that ended last between two semesters", async () => {
    const semesters = await prismaClient.semester.findMany({ orderBy: { start_date: "asc" } });
    const between = addDays(formatIsoDate(semesters[1]!.start_date), -1);
    expect((await semesterOn(between)).id).toBe(semesters[0]!.id);
  });
});

describe("the month of uat:iep-month", () => {
  it("fills a month, and a second month goes on with the goals not reached yet", async () => {
    const args = { today: TEST_TODAY, studentId: world.id("ana"), teacher, coordinator };
    const september = await seedIepMonth({ ...args, month: "2026-09" });
    expect(september.goals).toBe(5);
    expect(september.reportId).not.toBeNull();
    const october = await seedIepMonth({ ...args, month: "2026-10" });
    expect(october.goals).toBe(4);
    expect(october.reportId).not.toBe(september.reportId);

    expect(await refreshIepMonthText({ month: "2026-10", studentId: world.id("ana"), teacher })).toBe(october.reportId);

    const weeks = await evidenceOf(world.id("ana"));
    expect(weeks).toHaveLength(september.weeks + october.weeks);
    expect(weeks.every((week) => week.review_status === IepEvidenceReview.APPROVED && week.attachments.length === 1)).toBe(true);
    await expect(seedIepMonth({ ...args, month: "2026-10" })).rejects.toThrow("already has evidence");
  }, 60_000);
});

describe("the semester of uat:iep-full", () => {
  it("goes from the Plan IEP to the semester report, and can be written again after a reset", async () => {
    const args = { today: TEST_TODAY, studentId: world.id("ana"), teacher, coordinator, director };
    await seedIepFull(args);
    await resetIepOfStudent(world.id("ana"));
    expect(await prismaClient.iepPlan.count({ where: { student_id: world.id("ana") } })).toBe(0);
    const result = await seedIepFull(args);

    // July to November; November runs now.
    expect(result.months).toBe(5);
    const weeks = await evidenceOf(world.id("ana"));
    expect(weeks).toHaveLength(result.weeks);
    expect(weeks.every((week) => week.review_status === IepEvidenceReview.APPROVED)).toBe(true);
    const monthly = await reportsOf(world.id("ana"), IepReportType.MONTHLY);
    expect(monthly.map((report) => report.status)).toEqual([...Array.from({ length: 4 }, () => IepReportStatus.APPROVED), IepReportStatus.GENERATED]);
    expect((await reportsOf(world.id("ana"), IepReportType.MID_SEMESTER)).map((report) => report.status)).toEqual([IepReportStatus.APPROVED]);
    const [semester] = await reportsOf(world.id("ana"), IepReportType.SEMESTER);
    expect(semester?.status).toBe(IepReportStatus.GENERATED);
    const written = await prismaClient.iepNarrativeSection.findMany({ where: { narrative: { report_id: semester!.id } } });
    expect(written).toHaveLength(3);
    // The words are those of the student, not of the sample, and no month is left to fill in.
    const snapshots = JSON.stringify([written.map((section) => section.value), weeks]);
    expect(snapshots).not.toContain("Kirana");
    expect(snapshots).not.toContain("{month}");
  }, 120_000);

  it("sends the approved reports to the guardians when the student has one", async () => {
    const guardian = await prismaClient.guardian.create({ data: { central_id: "seed-guardian-ana", student_id: world.id("ana"), full_name: "Ibu Ana", email: "seed-guardian-ana@test.local", relationship: "MOTHER", is_primary: true, is_active: true, synced_at: new Date() } });
    try {
      await seedIepFull({ today: TEST_TODAY, studentId: world.id("ana"), teacher, coordinator, director });
      expect(await prismaClient.iepReport.count({ where: { student_id: world.id("ana"), delivery_state: IepDeliveryState.SENT } })).toBe(5);
    } finally {
      await prismaClient.iepReportPublication.deleteMany({ where: { report: { student_id: world.id("ana") } } });
      await prismaClient.guardian.delete({ where: { id: guardian.id } });
    }
  }, 120_000);
});
