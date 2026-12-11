import { describe, expect, it } from "vitest";
import { monthlyLocks, periodLocks } from "#lib/utils/class-narrative-lock.ts";

const section = (id: string) => ({ subject: { id } });

describe("what the narrative writes into the report", () => {
  it("locks every subject of a monthly report", () => {
    const locks = monthlyLocks([section("a"), section("b"), section("c")]);
    expect([...locks.subjects]).toEqual(["a", "b", "c"]);
  });

  it("locks every activity of a Mid Semester or Semester report", () => {
    const locks = periodLocks([
      { activities: [{ subject: { id: "a" } }] },
      { activities: [{ subject: { id: "p" } }] },
    ]);
    expect([...locks.subjects]).toEqual(["a", "p"]);
  });
});
