import { weekLabelParts } from "./iep-evidence.ts";
import { monthLabelParts } from "./iep-sections.ts";
import { planHasWeeks, planMonthName, withWeek } from "./iep.ts";
import type { IepPlanItem } from "#lib/validation/iep.ts";

// How many months are shown before the rest wait behind Show All.
export const READY_MONTHS_SHOWN = 6;

export type ReadyMonth = { id: string; name: string; year: string; week: string; href: string };

// The months whose plan is ready, newest first, each leading to the first week of the month on the page the person is on. The month looked at is left out.
export function readyMonths(plans: readonly IepPlanItem[], route: string, exceptId: string | undefined): ReadyMonth[] {
  return plans
    .filter((plan) => planHasWeeks(plan.plan_status) && plan.id !== exceptId)
    .toSorted((a, b) => b.period_start.localeCompare(a.period_start))
    .map((plan) => {
      const first = plan.units[0]?.week_starting ?? plan.period_start;
      const { name, year } = monthLabelParts(planMonthName(plan));
      return { id: plan.id, name, year, week: `${plan.units[0]?.week_number ?? 1} · ${weekLabelParts(first)[1]}`, href: withWeek(route, first) };
    });
}
