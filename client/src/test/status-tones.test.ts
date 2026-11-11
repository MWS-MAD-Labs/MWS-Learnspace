import { describe, expect, it } from "vitest";
import { IepGoalStatus, IepPlanStatus } from "#lib/constants/iep.ts";
import { ObservationStatus } from "#lib/constants/observation.ts";
import { BadgeTone } from "#lib/constants/ui.ts";
import { ENDED_TONE, GOAL_STATUS_TONE, PLAN_STATUS_TONE, goalCardTone } from "#lib/utils/iep.ts";
import { STATUS_TONE, dueTone, instrumentTone, progressTone } from "#lib/utils/observation.ts";

// A status keeps one color everywhere: not started grey, under way blue, done green, stopped red. Yellow is only for what needs a look.
describe("status tones", () => {
  it("colors an observation by where it stands", () => {
    expect(STATUS_TONE).toEqual({
      [ObservationStatus.PENDING]: BadgeTone.NEUTRAL,
      [ObservationStatus.IN_PROGRESS]: BadgeTone.INFO,
      [ObservationStatus.COMPLETED]: BadgeTone.SUCCESS,
      [ObservationStatus.CANCELLED]: BadgeTone.DANGER,
    });
  });

  it("colors a plan and a goal", () => {
    expect(PLAN_STATUS_TONE[IepPlanStatus.READY]).toBe(BadgeTone.SUCCESS);
    expect(PLAN_STATUS_TONE[IepPlanStatus.DRAFT]).toBe(BadgeTone.INFO);
    expect(PLAN_STATUS_TONE[IepPlanStatus.NOT_STARTED]).toBe(BadgeTone.NEUTRAL);
    expect(GOAL_STATUS_TONE[IepGoalStatus.ACTIVE]).toBe(BadgeTone.INFO);
    expect(GOAL_STATUS_TONE[IepGoalStatus.ACHIEVED]).toBe(BadgeTone.ACCENT);
  });

  it("colors an instrument draft yellow and a published one green", () => {
    expect(instrumentTone(false)).toBe(BadgeTone.WARNING);
    expect(instrumentTone(true)).toBe(BadgeTone.SUCCESS);
  });

  it("marks a due date red only for an open observation that is late", () => {
    expect(dueTone("2026-11-01", ObservationStatus.PENDING, "2026-11-02")).toBe(BadgeTone.DANGER);
    expect(dueTone("2026-11-01", ObservationStatus.IN_PROGRESS, "2026-11-02")).toBe(BadgeTone.DANGER);
    expect(dueTone("2026-11-02", ObservationStatus.PENDING, "2026-11-02")).toBe(BadgeTone.NEUTRAL);
    expect(dueTone("2026-11-01", ObservationStatus.COMPLETED, "2026-11-02")).toBe(BadgeTone.NEUTRAL);
    expect(dueTone("2026-11-01", ObservationStatus.CANCELLED, "2026-11-02")).toBe(BadgeTone.NEUTRAL);
  });

  it("turns the progress green once every question is answered", () => {
    expect(progressTone(0, 4)).toBe(BadgeTone.INFO);
    expect(progressTone(3, 4)).toBe(BadgeTone.INFO);
    expect(progressTone(4, 4)).toBe(BadgeTone.SUCCESS);
    expect(progressTone(0, 0)).toBe(BadgeTone.INFO);
  });

  it("colors a goal card by its state, red when its period is over", () => {
    expect(goalCardTone(IepGoalStatus.ACTIVE, false)).toBe(BadgeTone.INFO);
    expect(goalCardTone(IepGoalStatus.ACHIEVED, false)).toBe(BadgeTone.ACCENT);
    expect(goalCardTone(IepGoalStatus.ACTIVE, true)).toBe(ENDED_TONE);
    expect(ENDED_TONE).toBe(BadgeTone.DANGER);
  });

  it("keeps the gold for a goal that was achieved", () => {
    expect(Object.values(STATUS_TONE)).not.toContain(BadgeTone.ACCENT);
    expect(Object.values(PLAN_STATUS_TONE)).not.toContain(BadgeTone.ACCENT);
    expect(Object.entries(GOAL_STATUS_TONE).filter(([, tone]) => tone === BadgeTone.ACCENT)).toEqual([[IepGoalStatus.ACHIEVED, BadgeTone.ACCENT]]);
  });

  it("uses yellow for no observation or plan status", () => {
    expect(Object.values(STATUS_TONE)).not.toContain(BadgeTone.WARNING);
    expect(Object.values(PLAN_STATUS_TONE)).not.toContain(BadgeTone.WARNING);
  });
});
