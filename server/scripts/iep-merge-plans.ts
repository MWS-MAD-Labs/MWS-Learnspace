import { readFileSync } from "node:fs";
import { prismaClient } from "../src/lib/prisma";

// Merges the monthly plans of a student into one plan a year (prisma/data/iep-merge-yearly-plans.sql). It only shows what would change
// unless it is run with --apply, and it is all or nothing.
const apply = process.argv.includes("--apply");
const sql = readFileSync(new URL("../prisma/data/iep-merge-yearly-plans.sql", import.meta.url), "utf8");
const code = sql.split("\n").filter((line) => !line.startsWith("--")).join("\n");
const statements = code.split(/;\s*\n/).map((statement) => statement.trim()).filter(Boolean);

class DryRun extends Error {}

const count = async (tx: Pick<typeof prismaClient, "iepPlan" | "iepGoal">) => ({ plans: await tx.iepPlan.count(), goals: await tx.iepGoal.count() });

const outside = await prismaClient.iepPlan.count({ where: { academic_year_id: null } });
let exitCode = 0;
try {
  await prismaClient
    .$transaction(async (tx) => {
      const before = await count(tx);
      for (const statement of statements) await tx.$executeRawUnsafe(statement);
      const after = await count(tx);
      console.log(`Plans ${before.plans} -> ${after.plans}, goals ${before.goals} -> ${after.goals}. ${outside} plans outside every semester stay as they are.`);
      if (!apply) throw new DryRun();
    }, { timeout: 10 * 60 * 1000 })
    .catch((error) => {
      if (!(error instanceof DryRun)) throw error;
      console.log("Dry run: nothing was changed. Run with --apply to merge.");
    });
} catch (error) {
  console.error(error);
  exitCode = 1;
} finally {
  await prismaClient.$disconnect();
}
process.exit(exitCode);
