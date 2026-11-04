import { SQL } from "bun";
import { redis } from "../src/lib/redis";

// Creates the database for UAT, or with `reset` throws it away first. It only ever touches a database whose name says "uat",
// and a Redis database of its own, so the data you develop with is never in the way.
const NAME_PATTERN = /^[a-z0-9_]*uat[a-z0-9_]*$/;
const TEST_REDIS_DBS = [0, 1];

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("DATABASE_URL is not set. Run this through `bun run uat:db`, which reads server/.env.uat.");
const url = new URL(databaseUrl);
const name = url.pathname.slice(1);
if (!NAME_PATTERN.test(name)) throw new Error(`Refusing to touch database "${name}": its name must contain "uat".`);
if (TEST_REDIS_DBS.includes(Number(process.env.REDIS_DB) || 0)) throw new Error("Refusing to use Redis database 0 or 1: they belong to development and tests. Set REDIS_DB to another number in .env.uat.");

const admin = new URL(databaseUrl);
admin.pathname = "/postgres";
admin.search = "";
const sql = new SQL(admin.toString());

let exitCode = 0;
try {
  if (process.argv.includes("reset")) {
    await sql`SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = ${name} AND pid <> pg_backend_pid()`;
    await sql.unsafe(`DROP DATABASE IF EXISTS ${name}`);
    await redis.flushdb();
    console.log(`Database ${name} and its Redis database are cleared.`);
  }
  const existing = await sql`SELECT 1 FROM pg_database WHERE datname = ${name}`;
  if (existing.length === 0) {
    await sql.unsafe(`CREATE DATABASE ${name}`);
    console.log(`Database ${name} created.`);
  }
  const migrate = Bun.spawn(["bunx", "prisma", "migrate", "deploy"], { env: process.env, stdout: "inherit", stderr: "inherit" });
  exitCode = await migrate.exited;
} catch (error) {
  console.error(`UAT database failed: ${String(error)}`);
  exitCode = 1;
} finally {
  await sql.close();
  redis.disconnect();
}
process.exit(exitCode);
