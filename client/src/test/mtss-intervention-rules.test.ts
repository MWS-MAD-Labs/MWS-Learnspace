import { describe, expect, it } from "vitest";
import { MtssCriterion, MtssDirection, MtssFrequency, MtssInterventionStep, MtssProgressMode, MtssSafetyFact, MtssSafetyOutcome, MtssSignal, MtssTier } from "#lib/constants/mtss.ts";
import {
  TIER_RULES,
  canGoToStep,
  checkInDates,
  dueLabel,
  emptyInterventionForm,
  interventionBody,
  isOverdue,
  outcomeOf,
  parseNumber,
  progressLabel,
  reviewOn,
  stepErrors,
  stepsFor,
  startsOn,
  type InterventionForm,
} from "#lib/utils/mtss-intervention.ts";
import { goal, intervention, levelGoal } from "./intervention-fixtures.ts";

const STEP = MtssInterventionStep;
const filled = (over: Partial<InterventionForm> = {}): InterventionForm => ({
  ...emptyInterventionForm("s1"),
  focus_area_id: "a1",
  tier: MtssTier.TIER_2,
  goal_template_id: goal().id,
  baseline_value: "40",
  target_value: "60",
  criterion: MtssCriterion.TARGET_THREE_IN_ROW,
  duration_weeks: 6,
  frequency: MtssFrequency.WEEKLY,
  strategy_ids: ["x1"],
  ...over,
});
const keys = (form: InterventionForm, step: MtssInterventionStep, chosen = goal()) => Object.keys(stepErrors(form, step, chosen)).sort();

describe("what a tier asks, as the server asks it", () => {
  it("is the table of the tiers: durations, frequencies, data, strategies and the safety screen", () => {
    expect(TIER_RULES[MtssTier.TIER_1]).toEqual({ durations: [2, 4, 6], frequencies: ["BIWEEKLY", "WEEKLY", "TWICE_WEEKLY"], needsMeasure: false, minStrategies: 0, needsSafetyScreen: false });
    expect(TIER_RULES[MtssTier.TIER_2]).toEqual({ durations: [6, 8], frequencies: ["WEEKLY", "TWICE_WEEKLY"], needsMeasure: true, minStrategies: 1, needsSafetyScreen: true });
    expect(TIER_RULES[MtssTier.TIER_3]).toEqual({ durations: [4, 6], frequencies: ["TWICE_WEEKLY", "DAILY"], needsMeasure: true, minStrategies: 1, needsSafetyScreen: true });
  });

  it("shows the safety step for Tier 2 and 3 only", () => {
    expect(stepsFor(MtssTier.TIER_1).map((step) => step.value)).not.toContain(STEP.SAFETY);
    expect(stepsFor(MtssTier.TIER_2).map((step) => step.value)).toContain(STEP.SAFETY);
    expect(stepsFor(null).map((step) => step.value)).not.toContain(STEP.SAFETY);
    expect(stepsFor(MtssTier.TIER_3).map((step) => step.value).at(-1)).toBe(STEP.REVIEW);
  });
});

describe("what is wrong at each step", () => {
  it("asks for a student, a focus area and a tier", () => {
    const empty = emptyInterventionForm();

    expect(keys(empty, STEP.STUDENT)).toEqual(["student"]);
    expect(keys(empty, STEP.FOCUS_AREA)).toEqual(["focus_area"]);
    expect(keys(empty, STEP.TIER)).toEqual(["tier"]);
    expect(keys(filled(), STEP.STUDENT)).toEqual([]);
  });

  it("asks for a goal and a criterion the goal offers", () => {
    expect(keys(filled({ goal_template_id: "" }), STEP.GOAL, null as never)).toEqual(["goal"]);
    expect(keys(filled({ criterion: null }), STEP.GOAL)).toEqual(["criterion"]);
    expect(keys(filled({ criterion: MtssCriterion.CONSISTENT_TWICE_IN_ROW }), STEP.GOAL)).toEqual(["criterion"]);
    expect(keys(filled(), STEP.GOAL)).toEqual([]);
  });

  it("wants a number baseline and target for Tier 2 and 3, with the target better than the baseline", () => {
    expect(keys(filled({ baseline_value: "", target_value: "" }), STEP.GOAL)).toEqual(["baseline", "target"]);
    expect(keys(filled({ target_value: "" }), STEP.GOAL)).toEqual(["target"]);
    expect(keys(filled({ baseline_value: "" }), STEP.GOAL)).toEqual(["baseline"]);
    expect(keys(filled({ baseline_value: "abc" }), STEP.GOAL)).toEqual(["baseline"]);
    expect(keys(filled({ target_value: "40" }), STEP.GOAL)).toEqual(["target"]);
    expect(keys(filled({ target_value: "30" }), STEP.GOAL)).toEqual(["target"]);
    expect(stepErrors(filled({ target_value: "30" }), STEP.GOAL, goal()).target).toContain("higher");
  });

  it("counts a lower value as better when the goal says so", () => {
    const lower = goal({ direction: MtssDirection.LOWER_IS_BETTER });

    expect(keys(filled({ baseline_value: "8", target_value: "3" }), STEP.GOAL, lower)).toEqual([]);
    expect(keys(filled({ baseline_value: "8", target_value: "12" }), STEP.GOAL, lower)).toEqual(["target"]);
    expect(stepErrors(filled({ baseline_value: "8", target_value: "12" }), STEP.GOAL, lower).target).toContain("lower");
  });

  it("lets Tier 1 leave the baseline and the target out, but not give half of them", () => {
    const tier1 = (over: Partial<InterventionForm>) => filled({ tier: MtssTier.TIER_1, ...over });

    expect(keys(tier1({ baseline_value: "", target_value: "" }), STEP.GOAL)).toEqual([]);
    expect(keys(tier1({ target_value: "" }), STEP.GOAL)).toEqual(["target"]);
  });

  it("asks a baseline level for an observation goal of Tier 2 and 3 and no numbers", () => {
    const level = (over: Partial<InterventionForm>) => filled({ goal_template_id: levelGoal().id, baseline_value: "", target_value: "", criterion: MtssCriterion.CONSISTENT_TWICE_IN_ROW, baseline_signal: MtssSignal.EMERGING, ...over });

    expect(keys(level({}), STEP.GOAL, levelGoal())).toEqual([]);
    expect(keys(level({ baseline_signal: null }), STEP.GOAL, levelGoal())).toEqual(["level"]);
    expect(keys(level({ baseline_signal: null, tier: MtssTier.TIER_1 }), STEP.GOAL, levelGoal())).toEqual([]);
  });

  it("asks the number of strategies of the tier: none to three, and at least one for Tier 2 and 3", () => {
    expect(keys(filled({ strategy_ids: [] }), STEP.STRATEGY)).toEqual(["strategies"]);
    expect(keys(filled({ strategy_ids: ["a", "b", "c", "d"] }), STEP.STRATEGY)).toEqual(["strategies"]);
    expect(keys(filled({ strategy_ids: ["a", "b", "c"] }), STEP.STRATEGY)).toEqual([]);
    expect(keys(filled({ tier: MtssTier.TIER_1, strategy_ids: [] }), STEP.STRATEGY)).toEqual([]);
  });

  it("asks a duration and a frequency the tier allows", () => {
    expect(keys(filled({ duration_weeks: null, frequency: null }), STEP.SCHEDULE)).toEqual(["duration", "frequency"]);
    expect(keys(filled({ duration_weeks: 4 }), STEP.SCHEDULE)).toEqual(["duration"]);
    expect(keys(filled({ frequency: MtssFrequency.DAILY }), STEP.SCHEDULE)).toEqual(["frequency"]);
    expect(keys(filled({ tier: MtssTier.TIER_3, duration_weeks: 4, frequency: MtssFrequency.DAILY }), STEP.SCHEDULE)).toEqual([]);
  });

  it("takes any whole number of weeks from 1 to 12 for a custom schedule, and a start day today or up to 30 days back", () => {
    const custom = (over: Partial<InterventionForm>) => filled({ custom_schedule: true, duration_weeks: 1, ...over });
    const at = (form: InterventionForm) => Object.keys(stepErrors(form, STEP.SCHEDULE, goal(), "2026-11-16")).sort();

    expect(at(custom({}))).toEqual([]);
    expect(at(custom({ duration_weeks: 12 }))).toEqual([]);
    expect(at(custom({ duration_weeks: 13 }))).toEqual(["duration"]);
    expect(at(custom({ duration_weeks: 0 }))).toEqual(["duration"]);
    expect(at(custom({ duration_weeks: 1.5 }))).toEqual(["duration"]);
    expect(at(custom({ duration_weeks: null }))).toEqual(["duration"]);
    expect(at(custom({ started_on: "2026-11-16" }))).toEqual([]);
    expect(at(custom({ started_on: "2026-10-17" }))).toEqual([]);
    expect(at(custom({ started_on: "2026-10-16" }))).toEqual(["start"]);
    expect(at(custom({ started_on: "2026-11-17" }))).toEqual(["start"]);
    expect(at(custom({ started_on: "2026-13-40" }))).toEqual(["start"]);
    expect(at(custom({ frequency: MtssFrequency.DAILY }))).toEqual(["frequency"]);
    expect(at(filled({ duration_weeks: 3 }))).toEqual(["duration"]);
  });

  it("sends a custom schedule with its start day, and no start day for a schedule of the tier", () => {
    const custom = interventionBody(filled({ custom_schedule: true, duration_weeks: 1, started_on: "2026-11-09" }), goal())!;
    const preset = interventionBody(filled({ started_on: "2026-11-09" }), goal())!;

    expect(custom).toMatchObject({ custom_schedule: true, duration_weeks: 1, started_on: "2026-11-09" });
    expect(preset).toMatchObject({ custom_schedule: false, started_on: null });
    expect(interventionBody(filled({ custom_schedule: true, duration_weeks: 2 }), goal())!.started_on).toBeNull();
  });

  it("spaces the check-ins as the server does, from the start day until the review", () => {
    expect(checkInDates("2026-11-16", 2, MtssFrequency.WEEKLY)).toEqual(["2026-11-23"]);
    expect(checkInDates("2026-11-16", 3, MtssFrequency.TWICE_WEEKLY)).toEqual(["2026-11-20", "2026-11-24", "2026-11-28", "2026-12-02", "2026-12-06"]);
    expect(checkInDates("2026-11-16", 1, MtssFrequency.BIWEEKLY)).toEqual([]);
    expect(checkInDates("2026-11-16", 1, MtssFrequency.DAILY)).toHaveLength(6);
    expect(startsOn(filled({ custom_schedule: true, started_on: "2026-11-09" }), "2026-11-16")).toBe("2026-11-09");
    expect(startsOn(filled({ started_on: "2026-11-09" }), "2026-11-16")).toBe("2026-11-16");
  });

  it("takes a pathway reference with a formal pathway only, in the safety step of Tier 2 and 3", () => {
    const parallel = { ...emptyInterventionForm().safety, [MtssSafetyFact.DEVELOPMENTAL_NEED]: true };

    expect(keys(filled({ pathway_reference: "SE-1" }), STEP.SAFETY)).toEqual(["pathway"]);
    expect(keys(filled({ pathway_reference: "SE-1", safety: parallel }), STEP.SAFETY)).toEqual([]);
    expect(keys(filled({ tier: MtssTier.TIER_1, pathway_reference: "SE-1" }), STEP.SAFETY)).toEqual([]);
  });

  it("holds every step in the review", () => {
    expect(keys(filled(), STEP.REVIEW)).toEqual([]);
    expect(keys(filled({ student_id: "", duration_weeks: null }), STEP.REVIEW)).toEqual(["duration", "student"]);
  });
});

describe("going to a step", () => {
  it("goes back freely and ahead only when every step before it is right", () => {
    const empty = emptyInterventionForm();

    expect(canGoToStep(empty, null, STEP.FOCUS_AREA, STEP.STUDENT)).toBe(true);
    expect(canGoToStep(empty, null, STEP.STUDENT, STEP.FOCUS_AREA)).toBe(false);
    expect(canGoToStep(filled(), goal(), STEP.STUDENT, STEP.REVIEW)).toBe(true);
    expect(canGoToStep(filled({ duration_weeks: null }), goal(), STEP.STUDENT, STEP.REVIEW)).toBe(false);
  });

  it("does not go past the safety step when the screen stops the intervention, and has no safety step for Tier 1", () => {
    const stopped = filled({ safety: { ...emptyInterventionForm().safety, [MtssSafetyFact.IMMEDIATE_DANGER]: true } });

    expect(canGoToStep(stopped, goal(), STEP.SAFETY, STEP.REVIEW)).toBe(false);
    expect(canGoToStep(filled({ tier: MtssTier.TIER_1 }), goal(), STEP.SCHEDULE, STEP.SAFETY)).toBe(false);
    expect(canGoToStep(filled({ tier: MtssTier.TIER_1, duration_weeks: 4, frequency: MtssFrequency.BIWEEKLY, strategy_ids: [] }), goal(), STEP.SCHEDULE, STEP.REVIEW)).toBe(true);
  });
});

describe("the request the form sends", () => {
  it("sends the numbers of a number goal with the safety facts for Tier 2", () => {
    expect(interventionBody(filled(), goal())).toEqual({
      student_id: "s1",
      focus_area_id: "a1",
      tier: "TIER_2",
      goal_template_id: goal().id,
      baseline_value: 40,
      target_value: 60,
      baseline_signal: null,
      criterion: "TARGET_THREE_IN_ROW",
      duration_weeks: 6,
      frequency: "WEEKLY",
      custom_schedule: false,
      started_on: null,
      strategy_ids: ["x1"],
      safety: { immediate_danger: false, safeguarding: false, self_harm_or_threat: false, medical_concern: false, developmental_need: false, formal_request: false, pathway_reference: null },
    });
  });

  it("sends the level of an observation goal and no numbers, and no safety screen for Tier 1", () => {
    const body = interventionBody(filled({ tier: MtssTier.TIER_1, goal_template_id: levelGoal().id, baseline_signal: MtssSignal.EMERGING, criterion: MtssCriterion.CONSISTENT_TWICE_IN_ROW, duration_weeks: 4, frequency: MtssFrequency.BIWEEKLY }), levelGoal());

    expect(body).toMatchObject({ baseline_value: null, target_value: null, baseline_signal: "EMERGING", safety: null });
  });

  it("sends a pathway reference only with a formal pathway, trimmed", () => {
    const parallel = { ...emptyInterventionForm().safety, [MtssSafetyFact.FORMAL_REQUEST]: true };

    expect(interventionBody(filled({ safety: parallel, pathway_reference: " SE-9 " }), goal())!.safety!.pathway_reference).toBe("SE-9");
    expect(interventionBody(filled({ pathway_reference: "SE-9" }), goal())!.safety!.pathway_reference).toBeNull();
    expect(interventionBody(filled({ tier: null }), goal())).toBeNull();
  });

  it("reads a number with at most two decimals and nothing past the limit", () => {
    expect([parseNumber("40"), parseNumber(" 4.5 "), parseNumber("4.25"), parseNumber("4.255"), parseNumber("-1"), parseNumber("1e3"), parseNumber(""), parseNumber("2000000")]).toEqual([40, 4.5, 4.25, null, null, null, null, null]);
  });
});

describe("the safety screen", () => {
  it("stops for danger, a safeguarding concern, self-harm or a medical concern, and runs alongside for a developmental need or a request", () => {
    const facts = (over: Partial<Record<MtssSafetyFact, boolean>>) => ({ ...emptyInterventionForm().safety, ...over });

    expect(outcomeOf(facts({}))).toBe(MtssSafetyOutcome.CLEAR_FOR_MTSS);
    for (const fact of [MtssSafetyFact.IMMEDIATE_DANGER, MtssSafetyFact.SAFETY_CONCERN, MtssSafetyFact.SELF_HARM_OR_THREAT, MtssSafetyFact.MEDICAL_CONCERN]) {
      expect(outcomeOf(facts({ [fact]: true }))).toBe(MtssSafetyOutcome.STOP_AND_ESCALATE);
    }
    expect(outcomeOf(facts({ [MtssSafetyFact.DEVELOPMENTAL_NEED]: true }))).toBe(MtssSafetyOutcome.PARALLEL_FORMAL_PATHWAY);
    expect(outcomeOf(facts({ [MtssSafetyFact.FORMAL_REQUEST]: true, [MtssSafetyFact.MEDICAL_CONCERN]: true }))).toBe(MtssSafetyOutcome.STOP_AND_ESCALATE);
  });
});

describe("what the list says about an intervention", () => {
  it("says where the student stands: baseline, now and target with the unit", () => {
    expect(progressLabel(intervention())).toBe("baseline 40, now 52, target 60 words per minute");
    expect(progressLabel(intervention({ progress: { baseline: 40, latest: null, target: 60, unit: "words per minute", direction: MtssDirection.HIGHER_IS_BETTER } }))).toBe("baseline 40, target 60 words per minute");
    expect(progressLabel(intervention({ progress: { baseline: null, latest: null, target: null, unit: null, direction: null } }))).toBe("No data yet");
  });

  it("says the levels of an observation goal", () => {
    const level = intervention({
      goal: { template_id: levelGoal().id, title: "Self-Regulation", mode: MtssProgressMode.QUALITATIVE, unit: null, direction: null },
      progress: { baseline: MtssSignal.EMERGING, latest: MtssSignal.DEVELOPING, target: null, unit: null, direction: null },
    });

    expect(progressLabel(level)).toBe("baseline Emerging, now Developing");
  });

  it("calls a check-in due before today overdue, and none when it is not running", () => {
    expect(isOverdue("2026-11-15", "2026-11-16")).toBe(true);
    expect(isOverdue("2026-11-16", "2026-11-16")).toBe(false);
    expect(isOverdue(null, "2026-11-16")).toBe(false);
    expect(dueLabel(null)).toBe("");
  });

  it("reviews an intervention after its weeks", () => {
    expect(reviewOn("2026-11-16", 6)).toBe("2026-12-28");
  });
});
