import { MtssInterventionStatus, MtssTier } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import { formatIsoDate } from "../utils/date";

export type MtssSnapshot = {
  // Every focus area the school watches, with where the student stands in it: no plan means at grade level in the first tier.
  foundational: { area: string; band: string; tier: string; focus_skill: string; progress_check: string }[];
  // What is planned for the areas the student has a plan in, for the period.
  plan: { area: string; tier: string; strategies: string; short_term_goal: string }[];
  next_check_in: string | null;
};

const TIER_LABEL: Record<MtssTier, string> = { TIER_1: "Tier 1", TIER_2: "Tier 2", TIER_3: "Tier 3" };
const FREQUENCY_LABEL: Record<string, string> = { BIWEEKLY: "Every Two Weeks", WEEKLY: "Weekly", TWICE_WEEKLY: "Twice a Week", DAILY: "Daily" };
const AT_GRADE_LEVEL = "At Grade Level";
const BELOW_GRADE_LEVEL = "Below Grade Level";
const NONE = "N/A";

// The Baseline Diagnostic and MTSS Snapshot of the Mid Semester report: made from the interventions of the student, which Learnspace keeps. The tier of the plan
// tells the band: a plan in the second or third tier is a student below grade level in that area, and no plan is a student at grade level.
export class MidSemesterMtssService {
  static async forStudent(studentId: string): Promise<MtssSnapshot> {
    const areas = await prismaClient.mtssFocusArea.findMany({ where: { is_active: true, is_universal: false }, select: { id: true, name: true }, orderBy: { name: "asc" } });
    const running = await prismaClient.mtssIntervention.findMany({
      where: { student_id: studentId, status: { in: [MtssInterventionStatus.ACTIVE, MtssInterventionStatus.PAUSED] } },
      select: { focus_area_id: true, tier: true, goal_title: true, frequency: true, review_on: true, target_value: true, unit: true, strategies: { select: { strategy: { select: { name: true } } } } },
      orderBy: { started_on: "desc" },
    });
    // The deepest tier of an area is the one that counts.
    const rank = (tier: MtssTier) => Object.keys(TIER_LABEL).indexOf(tier);
    const byArea = new Map<string, (typeof running)[number]>();
    for (const row of running) {
      const current = byArea.get(row.focus_area_id);
      if (!current || rank(row.tier) > rank(current.tier)) byArea.set(row.focus_area_id, row);
    }
    const foundational = areas.map((area) => {
      const row = byArea.get(area.id);
      return row
        ? { area: area.name, band: row.tier === MtssTier.TIER_1 ? AT_GRADE_LEVEL : BELOW_GRADE_LEVEL, tier: TIER_LABEL[row.tier], focus_skill: row.goal_title, progress_check: FREQUENCY_LABEL[row.frequency] ?? NONE }
        : { area: area.name, band: AT_GRADE_LEVEL, tier: TIER_LABEL[MtssTier.TIER_1], focus_skill: NONE, progress_check: NONE };
    });
    const names = new Map(areas.map((area) => [area.id, area.name]));
    const planned = [...byArea.values()].filter((row) => row.tier !== MtssTier.TIER_1 && names.has(row.focus_area_id));
    const plan = planned.map((row) => ({
      area: names.get(row.focus_area_id)!,
      tier: TIER_LABEL[row.tier],
      strategies: row.strategies.map((entry) => entry.strategy.name).sort((a, b) => a.localeCompare(b)).join(", ") || NONE,
      short_term_goal: row.target_value !== null ? `${row.goal_title} (target ${Number(row.target_value)}${row.unit ? ` ${row.unit}` : ""})` : row.goal_title,
    }));
    const dates = [...byArea.values()].map((row) => row.review_on).sort((a, b) => a.getTime() - b.getTime());
    return { foundational, plan, next_check_in: dates[0] ? formatIsoDate(dates[0]) : null };
  }
}
