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

afterAll(async () => {
  await prismaClient.$disconnect();
  redis.disconnect();
});
