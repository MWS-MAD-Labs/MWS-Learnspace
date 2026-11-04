import { seedApp } from "../src/dev-stack/seed-app";
import { DevWorld } from "../src/dev-stack/world";
import { prismaClient } from "../src/lib/prisma";
import { redis } from "../src/lib/redis";

// Fills what Learnspace owns (attendance, holidays, school hours, observations) after the first sync.
// It clears that data first, so it can be run again, and refuses any database that is not for UAT.
const NAME_PATTERN = /^[a-z0-9_]*uat[a-z0-9_]*$/;
const name = new URL(process.env.DATABASE_URL ?? "postgresql://x/none").pathname.slice(1);
if (!NAME_PATTERN.test(name)) throw new Error(`Refusing to seed database "${name}": its name must contain "uat".`);

let exitCode = 0;
try {
  const seeded = await seedApp(new DevWorld());
  await redis.flushdb();
  console.log(JSON.stringify(seeded, null, 2));
} catch (error) {
  console.error(`UAT seed failed: ${String(error)}`);
  exitCode = 1;
} finally {
  await prismaClient.$disconnect();
  redis.disconnect();
}
process.exit(exitCode);
