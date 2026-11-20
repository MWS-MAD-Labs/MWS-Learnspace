import { describe, expect, it } from "vitest";
import { MtssCriterion, MtssDirection, MtssProgressMode, MtssTier } from "#lib/constants/mtss.ts";
import { CRITERIA_BY_MODE, emptyGoalForm, goalBody, goalChanged, goalFormErrors, goalFormFrom, measureText, type GoalForm } from "#lib/utils/mtss-goal-catalog.ts";
import { goal, levelGoal } from "./intervention-fixtures.ts";

const number = (over: Partial<GoalForm> = {}): GoalForm => ({ focus_area_id: "a1", tiers: [MtssTier.TIER_2], title: "Reading Fluency", mode: MtssProgressMode.QUANTITATIVE, unit: "words per minute", direction: MtssDirection.HIGHER_IS_BETTER, criteria: [MtssCriterion.TARGET_ONCE], ...over });
const level = (over: Partial<GoalForm> = {}): GoalForm => ({ focus_area_id: "a1", tiers: [MtssTier.TIER_1], title: "Self-Regulation", mode: MtssProgressMode.QUALITATIVE, unit: "", direction: null, criteria: [MtssCriterion.CONSISTENT_TWICE_IN_ROW], ...over });
const keys = (form: GoalForm) => Object.keys(goalFormErrors(form)).sort();

describe("what is wrong with a goal", () => {
  it("is everything for an empty form, and nothing for a whole goal of either mode", () => {
    expect(keys(emptyGoalForm())).toEqual(["focus_area", "mode", "tiers", "title"]);
    expect(keys(number())).toEqual([]);
    expect(keys(level())).toEqual([]);
  });

  it("asks a focus area, a tier, and a title that is not blank or too long", () => {
    expect(keys(number({ focus_area_id: "" }))).toEqual(["focus_area"]);
    expect(keys(number({ tiers: [] }))).toEqual(["tiers"]);
    expect(keys(number({ title: "  " }))).toEqual(["title"]);
    expect(keys(number({ title: "x".repeat(101) }))).toEqual(["title"]);
    expect(keys(number({ title: "x".repeat(100) }))).toEqual([]);
  });

  it("asks a number goal for a unit and a direction, and an observation goal for neither", () => {
    expect(keys(number({ unit: "" }))).toEqual(["unit"]);
    expect(keys(number({ unit: "x".repeat(31) }))).toEqual(["unit"]);
    expect(keys(number({ direction: null }))).toEqual(["direction"]);
    expect(keys(level({ unit: "points" }))).toEqual([]);
  });

  it("takes the criteria of its mode only, one to four", () => {
    expect(keys(number({ criteria: [] }))).toEqual(["criteria"]);
    expect(keys(number({ criteria: [MtssCriterion.CONSISTENT_TWICE_IN_ROW] }))).toEqual(["criteria"]);
    expect(keys(level({ criteria: [MtssCriterion.TARGET_ONCE] }))).toEqual(["criteria"]);
    expect(keys(number({ criteria: [...CRITERIA_BY_MODE[MtssProgressMode.QUANTITATIVE]] }))).toEqual([]);
    expect(keys(number({ criteria: [...CRITERIA_BY_MODE[MtssProgressMode.QUANTITATIVE], MtssCriterion.CONSISTENT_TWICE_IN_ROW] }))).toEqual(["criteria"]);
  });
});

describe("the request of a goal", () => {
  it("sends the unit and the direction of a number goal, with a trimmed title and unit", () => {
    expect(goalBody(number({ title: " Reading ", unit: " words " }))).toEqual({ focus_area_id: "a1", tiers: ["TIER_2"], title: "Reading", mode: "QUANTITATIVE", unit: "words", direction: "HIGHER_IS_BETTER", criteria: ["TARGET_ONCE"] });
  });

  it("sends no unit and no direction for an observation goal, even when they were typed first", () => {
    expect(goalBody(level({ unit: "points", direction: MtssDirection.LOWER_IS_BETTER }))).toMatchObject({ mode: "QUALITATIVE", unit: null, direction: null });
    expect(goalBody(emptyGoalForm())).toBeNull();
  });
});

describe("whether a goal changed", () => {
  it("opens as it is, and counts a difference in any part but not in the order of tiers or criteria", () => {
    const now = goal({ tiers: [MtssTier.TIER_1, MtssTier.TIER_2], criteria: [MtssCriterion.TARGET_ONCE, MtssCriterion.TARGET_THREE_IN_ROW] });
    const form = goalFormFrom(now);

    expect(goalChanged(form, now)).toBe(false);
    expect(goalChanged({ ...form, tiers: [MtssTier.TIER_2, MtssTier.TIER_1] }, now)).toBe(false);
    expect(goalChanged({ ...form, criteria: [MtssCriterion.TARGET_THREE_IN_ROW, MtssCriterion.TARGET_ONCE] }, now)).toBe(false);
    expect(goalChanged({ ...form, title: " Reading Fluency " }, now)).toBe(false);
    expect(goalChanged({ ...form, title: "Reading Speed" }, now)).toBe(true);
    expect(goalChanged({ ...form, unit: "wpm" }, now)).toBe(true);
    expect(goalChanged({ ...form, direction: MtssDirection.LOWER_IS_BETTER }, now)).toBe(true);
    expect(goalChanged({ ...form, tiers: [MtssTier.TIER_1] }, now)).toBe(true);
    expect(goalChanged({ ...form, focus_area_id: "a2" }, now)).toBe(true);
  });
});

describe("how a goal is measured, as the table says it", () => {
  it("says the unit and the direction of a number, and observation for a level", () => {
    expect(measureText(goal())).toBe("A number: words per minute (higher is better)");
    expect(measureText(goal({ direction: MtssDirection.LOWER_IS_BETTER, unit: "incidents" }))).toBe("A number: incidents (lower is better)");
    expect(measureText(levelGoal())).toBe("Observation");
  });
});
