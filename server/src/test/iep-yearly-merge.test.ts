import { afterAll, beforeAll, beforeEach, describe, expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { prismaClient } from "../lib/prisma";
import { parseIsoDate } from "../utils/date";
import { goal, iepWorld, monday, WRITER } from "./iep-world";

const world = iepWorld("iepmerge");
const { api, signIn } = world;

const INDEX = "iep_plans_student_id_academic_year_id_key";

// The merge is for the data of before the plan of the year, which the unique index forbids, so the index is off while these tests hold plans of
// one year in pieces, and back after their plans are gone.
beforeAll(async () => {
  await world.setup();
  await prismaClient.$executeRawUnsafe(`DROP INDEX IF EXISTS "${INDEX}"`);
});
afterAll(async () => {
  await world.reset();
  await prismaClient.$executeRawUnsafe(`CREATE UNIQUE INDEX IF NOT EXISTS "${INDEX}" ON "iep_plans"("student_id", "academic_year_id")`);
  await world.teardown();
});
beforeEach(() => world.reset());

const statements = (() => {
  const sql = readFileSync(new URL("../../prisma/data/iep-merge-yearly-plans.sql", import.meta.url), "utf8");
  const code = sql.split("\n").filter((line) => !line.startsWith("--")).join("\n");
  return code.split(/;\s*\n/).map((statement) => statement.trim()).filter(Boolean);
})();

class Rollback extends Error {}

// Runs the merge in a transaction that is rolled back, after the checks.
async function merged(check: (tx: Parameters<Parameters<typeof prismaClient.$transaction>[0]>[0]) => Promise<void>) {
  await prismaClient
    .$transaction(async (tx) => {
      for (const statement of statements) await tx.$executeRawUnsafe(statement);
      await check(tx);
      throw new Rollback();
    })
    .catch((error) => {
      if (!(error instanceof Rollback)) throw error;
    });
}

// Two plans of ana in one academic year; the goal of the first is carried into the second.
async function twoPlans() {
  const teacher = await signIn(world.teacherOne, WRITER);
  await api.createPlan("ana", teacher, { period_start: monday(0) });
  await api.createPlan("ana", teacher, { period_start: monday(3) });
  const plans = await prismaClient.iepPlan.findMany({ where: { student_id: world.id("ana") }, orderBy: { period_start: "asc" } });
  const [first, second] = plans as [(typeof plans)[number], (typeof plans)[number]];
  const year = await prismaClient.academicYear.findFirstOrThrow();
  await prismaClient.iepPlan.updateMany({ where: { id: { in: [first.id, second.id] } }, data: { academic_year_id: year.id } });
  expect((await api.addGoal(first.id, teacher, goal())).status).toBe(201);
  const root = await prismaClient.iepGoal.findFirstOrThrow({ where: { plan_id: first.id }, include: { versions: true } });
  const author = root.versions[0]!.created_by_id;
  const link = await prismaClient.iepGoal.create({
    data: { plan_id: second.id, origin_goal_id: root.id, versions: { create: { version: 1, goal_text: "Carried", strategy_support: "Cards", created_by_id: author } } },
    include: { versions: true },
  });
  const entry = async (planId: string, week: string, goalRow: { id: string; versions: { id: string }[] }) => {
    const evidence = await prismaClient.iepWeeklyEvidence.create({ data: { student_id: first.student_id, plan_id: planId, week_starting: parseIsoDate(week), author_id: author } });
    await prismaClient.iepEvidenceEntry.create({
      data: { evidence_id: evidence.id, goal_id: goalRow.id, goal_version_id: goalRow.versions[0]!.id, goal_lifecycle_version: 1, score: 3, strategy_support: "S", response_outcome: "R", author_id: author },
    });
  };
  await entry(first.id, monday(0), root);
  await entry(second.id, monday(3), link);
  const [fresh] = await prismaClient.iepPlan.findMany({ where: { id: first.id } });
  return { first: fresh!, second, root, link, author };
}

describe("merging the plans of a year", () => {
  it("joins the plans of a student in one year into the first, with their goal chain as one goal", async () => {
    const { first, second, root, link } = await twoPlans();
    await merged(async (tx) => {
      expect(await tx.iepPlan.findUnique({ where: { id: second.id } })).toBeNull();
      const plan = await tx.iepPlan.findUniqueOrThrow({ where: { id: first.id } });
      expect(plan.period_start.toISOString()).toBe(first.period_start.toISOString());
      expect(plan.period_end.toISOString()).toBe(second.period_end.toISOString());
      expect(plan.version).toBe(first.version + 1);
      expect(await tx.iepGoal.findUnique({ where: { id: link.id } })).toBeNull();
      const goalNow = await tx.iepGoal.findUniqueOrThrow({ where: { id: root.id }, include: { versions: { orderBy: { version: "asc" } } } });
      expect(goalNow.plan_id).toBe(first.id);
      expect(goalNow.versions.map((version) => version.version)).toEqual([1, 2]);
      expect(goalNow.versions[1]!.goal_text).toBe("Carried");
      const evidence = await tx.iepWeeklyEvidence.findMany({ where: { student_id: first.student_id }, include: { entries: true } });
      expect(evidence).toHaveLength(2);
      expect(evidence.every((row) => row.plan_id === first.id && row.entries.every((entry) => entry.goal_id === root.id))).toBe(true);
    });
  });

  it("leaves a plan outside every academic year as it is", async () => {
    const { first, second } = await twoPlans();
    await prismaClient.iepPlan.update({ where: { id: second.id }, data: { academic_year_id: null } });
    await merged(async (tx) => {
      expect(await tx.iepPlan.findUnique({ where: { id: second.id } })).not.toBeNull();
      expect((await tx.iepPlan.findUniqueOrThrow({ where: { id: first.id } })).version).toBe(first.version);
    });
  });

  it("changes nothing for good when it is rolled back", async () => {
    const { first, second } = await twoPlans();
    await merged(async () => {});
    expect(await prismaClient.iepPlan.count({ where: { id: { in: [first.id, second.id] } } })).toBe(2);
  });
});
