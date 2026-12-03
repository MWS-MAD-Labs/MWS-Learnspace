import { describe, expect, it } from "vitest";
import { NO_LOCKS, locksOf } from "#lib/utils/class-narrative-lock.ts";

const subject = (id: string, version: number, homeroom_held = false) => ({ subject_id: id, homeroom_held, version });

describe("what the narrative writes into the report", () => {
  it("locks nothing while there is no narrative or nothing is saved in it", () => {
    expect(locksOf(null)).toEqual(NO_LOCKS);
    expect(locksOf({ subjects: [subject("a", 0, true)] } as never)).toEqual({ subjects: new Set(), homeroom: false });
  });

  it("locks a subject once it is saved, and the homeroom parts once a subject of the homeroom teacher is", () => {
    const locks = locksOf({ subjects: [subject("a", 2), subject("b", 1, true), subject("c", 0)] } as never);
    expect([...locks.subjects]).toEqual(["a", "b"]);
    expect(locks.homeroom).toBe(true);
    expect(locksOf({ subjects: [subject("a", 2)] } as never).homeroom).toBe(false);
  });
});
