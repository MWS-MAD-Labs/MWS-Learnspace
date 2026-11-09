import { describe, expect, it } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

// docs/rules.md, Database: a transaction has one connection, so its queries run one at a time.
const SERVICES = join(import.meta.dir, "..", "service");

// The text inside the parentheses of each Promise.all( call.
export function promiseAllArguments(source: string): string[] {
  const found: string[] = [];
  for (let at = source.indexOf("Promise.all("); at !== -1; at = source.indexOf("Promise.all(", at + 1)) {
    let depth = 0;
    let end = at + "Promise.all".length;
    for (; end < source.length; end += 1) {
      if (source[end] === "(") depth += 1;
      if (source[end] === ")" && --depth === 0) break;
    }
    found.push(source.slice(at, end + 1));
  }
  return found;
}

export const usesTransaction = (call: string) => /\btx\b/.test(call);

describe("queries inside a transaction", () => {
  it("never run together with Promise.all in a service", () => {
    const offenders = readdirSync(SERVICES)
      .filter((file) => file.endsWith(".ts"))
      .flatMap((file) => promiseAllArguments(readFileSync(join(SERVICES, file), "utf8")).filter(usesTransaction).map(() => file));

    expect(offenders).toEqual([]);
  });

  describe("the check itself", () => {
    it("finds a Promise.all that uses tx, also over several lines", () => {
      const source = "await Promise.all([\n  tx.student.count(),\n  tx.class.count(),\n]);";
      expect(promiseAllArguments(source).filter(usesTransaction)).toHaveLength(1);
    });

    it("lets a Promise.all on the pool through, and one that only mentions text like a transaction", () => {
      expect(promiseAllArguments("await Promise.all([prismaClient.student.count(), prismaClient.class.count()]);").filter(usesTransaction)).toEqual([]);
      expect(promiseAllArguments("await Promise.all([db.count(), txCount()]);").filter(usesTransaction)).toEqual([]);
    });

    it("reads nested parentheses to the end of the call", () => {
      const calls = promiseAllArguments("Promise.all([a(b(c)), d()]); other(tx);");
      expect(calls).toEqual(["Promise.all([a(b(c)), d()])"]);
    });
  });
});
