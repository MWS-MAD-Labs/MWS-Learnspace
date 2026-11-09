import { describe, expect, it } from "vitest";
import { IepGoalStatus, IepPlanStatus } from "#lib/constants/iep.ts";
import { ObservationStatus } from "#lib/constants/observation.ts";
import { BadgeTone } from "#lib/constants/ui.ts";
import { GOAL_STATUS_TONE, PLAN_STATUS_TONE } from "#lib/utils/iep.ts";
import { STATUS_TONE, instrumentTone } from "#lib/utils/observation.ts";

// A status keeps one color everywhere: waiting yellow, under way blue, done green, nothing yet grey.
describe("status tones", () => {
  it("colors an observation by where it stands", () => {
    expect(STATUS_TONE).toEqual({
      [ObservationStatus.PENDING]: BadgeTone.WARNING,
      [ObservationStatus.IN_PROGRESS]: BadgeTone.INFO,
      [ObservationStatus.COMPLETED]: BadgeTone.SUCCESS,
      [ObservationStatus.CANCELLED]: BadgeTone.NEUTRAL,
    });
  });

  it("colors a plan and a goal", () => {
    expect(PLAN_STATUS_TONE[IepPlanStatus.READY]).toBe(BadgeTone.SUCCESS);
    expect(PLAN_STATUS_TONE[IepPlanStatus.DRAFT]).toBe(BadgeTone.WARNING);
    expect(PLAN_STATUS_TONE[IepPlanStatus.NOT_STARTED]).toBe(BadgeTone.NEUTRAL);
    expect(GOAL_STATUS_TONE[IepGoalStatus.ACTIVE]).toBe(BadgeTone.INFO);
    expect(GOAL_STATUS_TONE[IepGoalStatus.ACHIEVED]).toBe(BadgeTone.SUCCESS);
  });

  it("colors an instrument draft yellow and a published one green", () => {
    expect(instrumentTone(false)).toBe(BadgeTone.WARNING);
    expect(instrumentTone(true)).toBe(BadgeTone.SUCCESS);
  });

  it("keeps a status color the same in two places", () => {
    expect(STATUS_TONE[ObservationStatus.PENDING]).toBe(PLAN_STATUS_TONE[IepPlanStatus.DRAFT]);
  });
});
