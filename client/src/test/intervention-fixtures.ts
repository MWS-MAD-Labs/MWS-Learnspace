import { MtssCriterion, MtssDirection, MtssFrequency, MtssInterventionStatus, MtssProgressMode, MtssSafetyOutcome, MtssTier } from "#lib/constants/mtss.ts";
import type { MtssCheckIn, MtssFocusArea, MtssFocusAreaCatalog, MtssGoalTemplate, MtssStrategyCatalog, MtssIntervention, MtssStrategy } from "#lib/validation/mtss.ts";

export const AREA_ID = "a1000000-0000-4000-8000-000000000001";
export const OTHER_AREA_ID = "a1000000-0000-4000-8000-000000000002";
export const GOAL_ID = "b1000000-0000-4000-8000-000000000001";
export const LEVEL_GOAL_ID = "b1000000-0000-4000-8000-000000000002";
export const STRATEGY_ID = "c1000000-0000-4000-8000-000000000001";
export const SECOND_STRATEGY_ID = "c1000000-0000-4000-8000-000000000002";
export const INTERVENTION_ID = "d1000000-0000-4000-8000-000000000001";

export const area = (over: Partial<MtssFocusArea> = {}): MtssFocusArea => ({ id: AREA_ID, name: "Indonesian", ...over });

export const goal = (over: Partial<MtssGoalTemplate> = {}): MtssGoalTemplate => ({
  id: GOAL_ID,
  focus_area: { id: AREA_ID, name: "Indonesian" },
  tiers: [MtssTier.TIER_1, MtssTier.TIER_2, MtssTier.TIER_3],
  title: "Reading Fluency",
  mode: MtssProgressMode.QUANTITATIVE,
  unit: "words per minute",
  direction: MtssDirection.HIGHER_IS_BETTER,
  criteria: [MtssCriterion.TARGET_ONCE, MtssCriterion.TARGET_THREE_IN_ROW],
  is_active: true,
  version: 1,
  ...over,
});

export const levelGoal = (over: Partial<MtssGoalTemplate> = {}): MtssGoalTemplate =>
  goal({ id: LEVEL_GOAL_ID, title: "Self-Regulation", mode: MtssProgressMode.QUALITATIVE, unit: null, direction: null, criteria: [MtssCriterion.CONSISTENT_TWICE_IN_ROW], ...over });

export const strategy = (over: Partial<MtssStrategy> = {}): MtssStrategy => ({
  id: STRATEGY_ID,
  name: "Read Aloud",
  overview: "The teacher reads with the student.",
  tiers: [MtssTier.TIER_1, MtssTier.TIER_2, MtssTier.TIER_3],
  duration_minutes: 15,
  group_friendly: true,
  is_active: true,
  ...over,
});

// The student of an intervention, whole, unless a test says otherwise.
export const studentOf = (over: Partial<MtssIntervention["student"]>): MtssIntervention["student"] => ({
  id: "5d000000-0000-4000-8000-000000000001",
  nis: "2401",
  full_name: "Ana Putri",
  gender: "FEMALE" as MtssIntervention["student"]["gender"],
  grade: { id: "9a000000-0000-4000-8000-000000000001", name: "Grade 3 Alpha" },
  se_teachers: [{ person_id: "p-se", name: "Guru SE" }],
  ...over,
});

export const strategyOf = (id: string, name: string, over: Partial<MtssIntervention["strategies"][number]> = {}): MtssIntervention["strategies"][number] => ({ id, name, overview: "The teacher reads with the student.", duration_minutes: 15, group_friendly: true, ...over });

export const intervention = (over: Partial<MtssIntervention> = {}): MtssIntervention => ({
  id: INTERVENTION_ID,
  student: studentOf({}),
  class: { id: "7c000000-0000-4000-8000-000000000001", name: "Class 3A" },
  focus_area: { id: AREA_ID, name: "Indonesian" },
  tier: MtssTier.TIER_2,
  status: MtssInterventionStatus.ACTIVE,
  owner: { person_id: "p-owner", name: "Rina Wulan" },
  goal: { template_id: GOAL_ID, title: "Reading Fluency", mode: MtssProgressMode.QUANTITATIVE, unit: "words per minute", direction: MtssDirection.HIGHER_IS_BETTER },
  baseline: { value: 40, signal: null },
  target_value: 60,
  criterion: MtssCriterion.TARGET_THREE_IN_ROW,
  frequency: MtssFrequency.WEEKLY,
  duration_weeks: 6,
  started_on: "2026-11-02",
  review_on: "2026-12-14",
  resumed_on: null,
  strategies: [strategyOf(STRATEGY_ID, "Read Aloud")],
  safety: { outcome: MtssSafetyOutcome.CLEAR_FOR_MTSS, pathway_reference: null, completed_at: "2026-11-02T03:00:00.000Z" },
  progress: { baseline: 40, latest: 52, target: 60, unit: "words per minute", direction: MtssDirection.HIGHER_IS_BETTER },
  check_ins_done: 2,
  criterion_met: false,
  next_check_in_due: "2026-11-20",
  can_check_in: true,
  can_edit: true,
  can_end: true,
  version: 1,
  ...over,
});

export const CHECK_IN_ID = "e1000000-0000-4000-8000-000000000001";
export const SECOND_CHECK_IN_ID = "e1000000-0000-4000-8000-000000000002";

export const checkIn = (over: Partial<MtssCheckIn> = {}): MtssCheckIn => ({
  id: CHECK_IN_ID,
  date: "2026-11-09",
  performed: true,
  skip_reason: null,
  value: 45,
  signal: null,
  note: "Read two pages without help.",
  weekly_focus: "CONTINUE" as MtssCheckIn["weekly_focus"],
  author: { person_id: "p-owner", name: "Rina Wulan" },
  version: 1,
  can_edit: true,
  ...over,
});

export const catalogArea = (over: Partial<MtssFocusAreaCatalog> = {}): MtssFocusAreaCatalog => ({
  id: AREA_ID,
  name: "Indonesian",
  is_universal: false,
  is_active: true,
  rules: [{ subject: { key: "bahasa indonesia", name: "Bahasa Indonesia" }, job_position: null, role: null }],
  version: 1,
  created_by: { person_id: "p-manager", name: "Manager One" },
  ...over,
});

export const catalogStrategy = (over: Partial<MtssStrategyCatalog> = {}): MtssStrategyCatalog => ({
  id: STRATEGY_ID,
  name: "Read Aloud",
  overview: "The teacher reads with the student.",
  how_it_works: "The teacher and the student read a page in turns.",
  tiers: [MtssTier.TIER_1, MtssTier.TIER_2],
  focus_areas: [{ id: AREA_ID, name: "Indonesian" }],
  best_for: ["Slow readers"],
  steps: ["Choose a short text", "Read it in turns"],
  materials: [],
  duration_minutes: 15,
  group_friendly: true,
  tags: ["reading"],
  is_active: true,
  version: 1,
  created_by: { person_id: "p-manager", name: "Manager One" },
  ...over,
});
