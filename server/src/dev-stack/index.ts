import { DEV_STACK_HOST, KEY_FILE } from "./constants";
import { startDevStack } from "./server";

// For local testing only. It signs people in without a password, so it never runs in production.
if (process.env.NODE_ENV === "production") {
  console.error("The dev stack signs people in without a password and must not run in production.");
  process.exit(1);
}

const stack = await startDevStack({ keyFile: KEY_FILE, host: DEV_STACK_HOST, port: Number(process.env.DEV_STACK_PORT) || undefined });
console.log(`Dev stack ready: ${stack.url}  (pick who to sign in as)`);
console.log("Learnspace: bun run uat:server, bun run uat:sync, bun run uat:seed. Client: bun run dev:uat (in client/).");
