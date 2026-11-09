import { afterAll } from "bun:test";
import { isTestEnvironment } from "../constants/environment";
import { prismaClient } from "../lib/prisma";
import { redis } from "../lib/redis";

if (!isTestEnvironment()) {
  throw new Error("Tests must run with NODE_ENV=test");
}

const databaseName = new URL(process.env.DATABASE_URL || "").pathname.replace(/^\//, "");
if (!databaseName.toLowerCase().includes("test")) {
  throw new Error(`Refusing to run tests against non-test database "${databaseName}"`);
}

// Two queries on one connection make pg warn once per process. That is a bug of ours, so a test run fails on it.
// The rule is in docs/rules.md, section Database.
let concurrentQueryWarning: string | null = null;
process.on("warning", (warning) => {
  if (warning.name === "DeprecationWarning" && warning.message.includes("client.query()")) concurrentQueryWarning = warning.message;
});

afterAll(async () => {
  if (concurrentQueryWarning) throw new Error(`A query ran while another was running on the same connection (docs/rules.md, Database): ${concurrentQueryWarning}`);
  await prismaClient.$disconnect();
  redis.disconnect();
});
