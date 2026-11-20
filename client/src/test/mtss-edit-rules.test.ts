import { describe, expect, it } from "vitest";
import { MtssCriterion, MtssFrequency, MtssTier } from "#lib/constants/mtss.ts";
import { canEditTarget, editBody, editErrors, editFormFrom, hasEditChanges, type InterventionEditForm } from "#lib/utils/mtss-edit.ts";
import { STRATEGY_ID, SECOND_STRATEGY_ID, goal, intervention, levelGoal, strategyOf } from "./intervention-fixtures.ts";

const running = intervention();
const form = (over: Partial<InterventionEditForm> = {}): InterventionEditForm => ({ ...editFormFrom(running), ...over });
const keys = (edit: InterventionEditForm, on = running, of = goal()) => Object.keys(editErrors(edit, on, of)).sort();

describe("the form of an intervention that is changed", () => {
  it("starts as the intervention is", () => {
    expect(editFormFrom(running)).toEqual({ target: "60", criterion: MtssCriterion.TARGET_THREE_IN_ROW, frequency: MtssFrequency.WEEKLY, strategy_ids: [STRATEGY_ID] });
  });

  it("has a target to change only with a baseline to compare it with", () => {
    expect(canEditTarget(running)).toBe(true);
    expect(canEditTarget(intervention({ baseline: { value: null, signal: null }, target_value: null }))).toBe(false);
  });
});

describe("what is wrong with a change", () => {
  it("keeps the target better than the baseline, and a number", () => {
    expect(keys(form())).toEqual([]);
    expect(keys(form({ target: "40" }))).toEqual(["target"]);
    expect(keys(form({ target: "30" }))).toEqual(["target"]);
    expect(keys(form({ target: "" }))).toEqual(["target"]);
    expect(keys(form({ target: "abc" }))).toEqual(["target"]);
  });

  it("counts a lower target as better when the goal says so", () => {
    const lower = intervention({ baseline: { value: 8, signal: null }, target_value: 3, goal: { ...running.goal, direction: "LOWER_IS_BETTER" as never } });

    expect(keys(form({ target: "5" }), lower, goal({ direction: "LOWER_IS_BETTER" as never }))).toEqual([]);
    expect(keys(form({ target: "12" }), lower, goal({ direction: "LOWER_IS_BETTER" as never }))).toEqual(["target"]);
  });

  it("takes only a criterion the goal offers", () => {
    expect(keys(form({ criterion: MtssCriterion.TARGET_ONCE }))).toEqual([]);
    expect(keys(form({ criterion: MtssCriterion.CONSISTENT_TWICE_IN_ROW }))).toEqual(["criterion"]);
  });

  it("takes only a frequency the tier allows", () => {
    expect(keys(form({ frequency: MtssFrequency.TWICE_WEEKLY }))).toEqual([]);
    expect(keys(form({ frequency: MtssFrequency.DAILY }))).toEqual(["frequency"]);
    expect(keys(form({ frequency: MtssFrequency.BIWEEKLY }))).toEqual(["frequency"]);
  });

  it("asks at least one strategy for Tier 2 and at most three, and none for Tier 1", () => {
    expect(keys(form({ strategy_ids: [] }))).toEqual(["strategies"]);
    expect(keys(form({ strategy_ids: ["a", "b", "c", "d"] }))).toEqual(["strategies"]);
    const tier1 = intervention({ tier: MtssTier.TIER_1, frequency: MtssFrequency.BIWEEKLY, baseline: { value: null, signal: null }, target_value: null, strategies: [] });
    expect(keys(editFormFrom(tier1), tier1)).toEqual([]);
  });

  it("does not ask a level of an observation goal, which was set when it started", () => {
    const level = intervention({ goal: { template_id: levelGoal().id, title: "Self-Regulation", mode: "QUALITATIVE" as never, unit: null, direction: null }, baseline: { value: null, signal: "EMERGING" as never }, target_value: null, criterion: MtssCriterion.CONSISTENT_TWICE_IN_ROW });

    expect(keys(editFormFrom(level), level, levelGoal())).toEqual([]);
  });
});

describe("whether anything changed", () => {
  it("is false for the form as it opened, and true for any difference", () => {
    expect(hasEditChanges(form(), running)).toBe(false);
    expect(hasEditChanges(form({ target: "65" }), running)).toBe(true);
    expect(hasEditChanges(form({ criterion: MtssCriterion.TARGET_ONCE }), running)).toBe(true);
    expect(hasEditChanges(form({ frequency: MtssFrequency.TWICE_WEEKLY }), running)).toBe(true);
    expect(hasEditChanges(form({ strategy_ids: [STRATEGY_ID, SECOND_STRATEGY_ID] }), running)).toBe(true);
  });

  it("does not count the same strategies in another order, or the same target written another way", () => {
    const two = intervention({ strategies: [strategyOf(STRATEGY_ID, "A"), strategyOf(SECOND_STRATEGY_ID, "B")] });

    expect(hasEditChanges(form({ strategy_ids: [SECOND_STRATEGY_ID, STRATEGY_ID] }), two)).toBe(false);
    expect(hasEditChanges(form({ target: "60.0" }), running)).toBe(false);
  });
});

describe("the request of a change", () => {
  it("sends the target, criterion, frequency and strategies with the version", () => {
    expect(editBody(form({ target: "65", frequency: MtssFrequency.TWICE_WEEKLY }), running)).toEqual({ target_value: 65, criterion: "TARGET_THREE_IN_ROW", frequency: "TWICE_WEEKLY", strategy_ids: [STRATEGY_ID], expected_version: 1 });
  });

  it("sends no target when there is no baseline to compare it with", () => {
    const flat = intervention({ baseline: { value: null, signal: null }, target_value: null });

    expect(editBody(editFormFrom(flat), flat).target_value).toBeNull();
  });
});
