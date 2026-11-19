import { describe, expect, it } from "bun:test";
import { MtssCriterion, MtssDirection, MtssSignal } from "../generated/prisma/client";
import { criterionMet, type DoneCheckIn } from "../utils/mtss-progress";

const at = (date: string, value: number | null, signal: MtssSignal | null = null): DoneCheckIn => ({ date, value, signal });
const HIGHER = MtssDirection.HIGHER_IS_BETTER;
const LOWER = MtssDirection.LOWER_IS_BETTER;

describe("when a goal measured by a number is met", () => {
  const rising = [at("2026-11-01", 40), at("2026-11-08", 55), at("2026-11-15", 62), at("2026-11-22", 64)];

  it("is met once when any check-in reaches the target, higher or lower being better", () => {
    expect(criterionMet(MtssCriterion.TARGET_ONCE, HIGHER, 60, rising)).toBe(true);
    expect(criterionMet(MtssCriterion.TARGET_ONCE, HIGHER, 70, rising)).toBe(false);
    expect(criterionMet(MtssCriterion.TARGET_ONCE, LOWER, 3, [at("2026-11-01", 8), at("2026-11-08", 3)])).toBe(true);
    expect(criterionMet(MtssCriterion.TARGET_ONCE, LOWER, 3, [at("2026-11-01", 8), at("2026-11-08", 4)])).toBe(false);
  });

  it("counts the target as reached at the target itself", () => {
    expect(criterionMet(MtssCriterion.TARGET_ONCE, HIGHER, 62, rising)).toBe(true);
    expect(criterionMet(MtssCriterion.TARGET_ONCE, LOWER, 3, [at("2026-11-01", 3)])).toBe(true);
  });

  it("wants the latest check-ins in a row, so a miss after a hit starts again", () => {
    expect(criterionMet(MtssCriterion.TARGET_TWICE_IN_ROW, HIGHER, 60, rising)).toBe(true);
    expect(criterionMet(MtssCriterion.TARGET_THREE_IN_ROW, HIGHER, 60, rising)).toBe(false);
    expect(criterionMet(MtssCriterion.TARGET_THREE_IN_ROW, HIGHER, 55, rising)).toBe(true);
    expect(criterionMet(MtssCriterion.TARGET_TWICE_IN_ROW, HIGHER, 60, [...rising, at("2026-11-29", 50)])).toBe(false);
  });

  it("holds for two weeks when the run of check-ins at the target spans fourteen days", () => {
    expect(criterionMet(MtssCriterion.TARGET_HELD_TWO_WEEKS, HIGHER, 55, rising)).toBe(true);
    expect(criterionMet(MtssCriterion.TARGET_HELD_TWO_WEEKS, HIGHER, 60, rising)).toBe(false);
    expect(criterionMet(MtssCriterion.TARGET_HELD_TWO_WEEKS, HIGHER, 55, [at("2026-11-01", 56), at("2026-11-14", 57)])).toBe(false);
    expect(criterionMet(MtssCriterion.TARGET_HELD_TWO_WEEKS, HIGHER, 55, [at("2026-11-01", 56), at("2026-11-15", 57)])).toBe(true);
    expect(criterionMet(MtssCriterion.TARGET_HELD_TWO_WEEKS, HIGHER, 55, [at("2026-11-01", 56)])).toBe(false);
  });

  it("is never met without a target, a direction or a value", () => {
    expect(criterionMet(MtssCriterion.TARGET_ONCE, HIGHER, null, rising)).toBe(false);
    expect(criterionMet(MtssCriterion.TARGET_ONCE, null, 60, rising)).toBe(false);
    expect(criterionMet(MtssCriterion.TARGET_ONCE, HIGHER, 60, [])).toBe(false);
    expect(criterionMet(MtssCriterion.TARGET_ONCE, HIGHER, 60, [at("2026-11-01", null)])).toBe(false);
  });
});

describe("when a goal measured by observation is met", () => {
  const level = (signal: MtssSignal, day: number) => at(`2026-11-${String(day).padStart(2, "0")}`, null, signal);

  it("wants the latest check-ins to be Consistent, two or three in a row", () => {
    const run = [level(MtssSignal.EMERGING, 1), level(MtssSignal.CONSISTENT, 8), level(MtssSignal.CONSISTENT, 15)];

    expect(criterionMet(MtssCriterion.CONSISTENT_TWICE_IN_ROW, null, null, run)).toBe(true);
    expect(criterionMet(MtssCriterion.CONSISTENT_THREE_IN_ROW, null, null, run)).toBe(false);
    expect(criterionMet(MtssCriterion.CONSISTENT_THREE_IN_ROW, null, null, [level(MtssSignal.CONSISTENT, 1), ...run.slice(1)])).toBe(true);
    expect(criterionMet(MtssCriterion.CONSISTENT_TWICE_IN_ROW, null, null, [...run, level(MtssSignal.DEVELOPING, 22)])).toBe(false);
  });
});
