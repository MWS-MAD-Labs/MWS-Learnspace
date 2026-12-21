// Rebuilds the test database from the migrations, as CI starts from an empty one.
const name = new URL(process.env.DATABASE_URL || "").pathname.replace(/^\//, "");
if (!name.toLowerCase().includes("test")) throw new Error(`Refusing to reset non-test database "${name}"`);
const result = Bun.spawnSync(["bunx", "prisma", "migrate", "reset", "--force"], { stdout: "inherit", stderr: "inherit" });
process.exit(result.exitCode ?? 1);
