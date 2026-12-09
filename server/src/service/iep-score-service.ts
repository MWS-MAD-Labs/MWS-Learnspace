import { IN_FORCE_ORDER } from "../utils/iep-goal-version";
import { IepErrorMessage } from "../constants/iep";
import { IepYearlyErrorMessage } from "../constants/iep-yearly";
import { LIMITS } from "../constants/limits";
import { Permission } from "../permissions";
import { IepEvidenceStatus, IepEvidenceVersionAction, IepGoalStatus, type Prisma } from "../generated/prisma/client";
import { ResponseError } from "../error/response-error";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import { parseIsoDate } from "../utils/date";
import { serializable } from "../utils/iep-transaction";
import type { IepScoresRequest } from "../validation/iep-evidence-validation";
import { IepAccessService } from "./iep-access-service";
import { assertPlanWeek, assertSchoolWeek, assertWeekStarted, recordVersion } from "./iep-evidence-service";
import { goalIsIn, pickedGoalIds } from "./iep-week-goal-picked";

const goalSelect = {
  id: true,
  status: true,
  lifecycle_version: true,
  introduced_week: true,
  plan: { select: { id: true, student_id: true, closed_at: true, period_start: true, period_end: true, weeks: true } },
  versions: { orderBy: IN_FORCE_ORDER, take: 1, select: { id: true, strategy_support: true, owners: { select: { member_person_id: true } } } },
} as const;

// Scores for a week written goal by goal, for many students at once: the draft of each student gets the score, the words stay as they are.
export type IepScoreBoard = {
  week_starting: string;
  groups: { key: string; goal_text: string; strategy_support: string; items: { goal_id: string; student: { id: string; full_name: string }; score: number | null; previous_score: number | null; achieved: boolean; locked: boolean }[] }[];
};

export class IepScoreService {
  // The goals of the week the person is responsible for, plan approved, gathered by their words so a goal given to many students is scored together.
  static async board(week: string, principal: AuthPrincipal): Promise<IepScoreBoard> {
    const students = await prismaClient.student.findMany({
      where: { AND: [await IepAccessService.reach(principal), { supports: { some: { member_person_id: principal.claims.sub } } }] },
      select: { id: true, full_name: true },
      orderBy: [{ full_name: "asc" }, { id: "asc" }],
    });
    const plans = await prismaClient.iepPlan.findMany({ where: { student_id: { in: students.map((s) => s.id) }, closed_at: null, period_start: { lte: parseIsoDate(week) }, period_end: { gte: parseIsoDate(week) } }, select: { id: true, student_id: true, period_start: true } });
    const open = new Set(plans.map((plan) => plan.id));
    const goals = await prismaClient.iepGoal.findMany({
      where: { plan_id: { in: [...open] }, status: IepGoalStatus.ACTIVE },
      orderBy: { created_at: "asc" },
      select: { id: true, plan_id: true, introduced_week: true, versions: { orderBy: IN_FORCE_ORDER, take: 1, select: { goal_text: true, strategy_support: true, owners: { select: { member_person_id: true } } } } },
    });
    const entries = await prismaClient.iepEvidenceEntry.findMany({ where: { goal_id: { in: goals.map((g) => g.id) }, evidence: { week_starting: parseIsoDate(week) } }, select: { goal_id: true, score: true, achievement_confirmed: true, evidence: { select: { status: true } } } });
    // The score each goal had in the last week before this one, for the person to compare with.
    const before = await prismaClient.iepEvidenceEntry.findMany({ where: { goal_id: { in: goals.map((g) => g.id) }, evidence: { week_starting: { lt: parseIsoDate(week) }, status: IepEvidenceStatus.SUBMITTED } }, orderBy: { evidence: { week_starting: "desc" } }, select: { goal_id: true, score: true } });
    const picked = new Map<string, Set<string> | null>();
    for (const plan of plans) picked.set(plan.id, await pickedGoalIds(prismaClient, plan.id, week));
    const groups = new Map<string, IepScoreBoard["groups"][number]>();
    for (const goal of goals) {
      const plan = plans.find((p) => p.id === goal.plan_id)!;
      const version = goal.versions[0]!;
      const own = picked.get(plan.id) ?? null;
      if (!(own ? own.has(goal.id) : goalIsIn(goal, plan, week)) || !version.owners.some((owner) => owner.member_person_id === principal.claims.sub)) continue;
      const key = `${version.goal_text}\n${version.strategy_support}`;
      const entry = entries.find((item) => item.goal_id === goal.id);
      const group = groups.get(key) ?? { key, goal_text: version.goal_text, strategy_support: version.strategy_support, items: [] };
      group.items.push({ goal_id: goal.id, student: students.find((s) => s.id === plan.student_id)!, score: entry?.score ?? null, previous_score: before.find((item) => item.goal_id === goal.id)?.score ?? null, achieved: entry?.achievement_confirmed ?? false, locked: entry?.evidence.status === IepEvidenceStatus.SUBMITTED });
      groups.set(key, group);
    }
    return { week_starting: week, groups: [...groups.values()] };
  }

  static async save(request: IepScoresRequest, principal: AuthPrincipal) {
    const goals: { goal: Prisma.IepGoalGetPayload<{ select: typeof goalSelect }>; score: number; achieved?: boolean }[] = [];
    for (const item of request.scores) {
      const goal = await prismaClient.iepGoal.findUnique({ where: { id: item.goal_id }, select: goalSelect });
      if (!goal) throw new ResponseError(400, IepErrorMessage.EVIDENCE_GOAL_UNKNOWN);
      await IepAccessService.assertCanWrite(goal.plan.student_id, principal);
      if (!principal.user.permissions.includes(Permission.IEP_WRITE) || !goal.versions[0]!.owners.some((owner) => owner.member_person_id === principal.claims.sub)) throw new ResponseError(403, IepErrorMessage.EVIDENCE_GOAL_NOT_YOURS);
      await assertPlanWeek(goal.plan, request.week_starting);
      await assertSchoolWeek(goal.plan, request.week_starting);
      goals.push({ goal, score: item.score, achieved: item.achieved });
    }
    assertWeekStarted(request.week_starting);
    // A score does not fall below the one of the last week sent.
    const before = await prismaClient.iepEvidenceEntry.findMany({ where: { goal_id: { in: goals.map((item) => item.goal.id) }, evidence: { week_starting: { lt: parseIsoDate(request.week_starting) }, status: IepEvidenceStatus.SUBMITTED } }, orderBy: { evidence: { week_starting: "desc" } }, select: { goal_id: true, score: true } });
    for (const { goal, score } of goals) {
      const last = before.find((item) => item.goal_id === goal.id);
      if (last && score < last.score) throw new ResponseError(400, IepErrorMessage.SCORE_BELOW_PREVIOUS);
    }
    await serializable(async (tx) => {
      const touched = new Set<string>();
      for (const { goal, score, achieved } of goals) {
        const plan = goal.plan;
        const own = await pickedGoalIds(tx, plan.id, request.week_starting);
        if (own && !own.has(goal.id)) throw new ResponseError(400, IepYearlyErrorMessage.GOAL_NOT_PICKED);
        if (goal.status !== IepGoalStatus.ACTIVE || (!own && !goalIsIn(goal, plan, request.week_starting))) throw new ResponseError(409, IepErrorMessage.EVIDENCE_GOAL_STALE);
        const key = { plan_id_week_starting: { plan_id: plan.id, week_starting: parseIsoDate(request.week_starting) } };
        let evidence = await tx.iepWeeklyEvidence.findUnique({ where: key, select: { id: true, status: true } });
        if (!evidence && plan.closed_at !== null) throw new ResponseError(409, IepErrorMessage.PLAN_CLOSED);
        if (evidence?.status === IepEvidenceStatus.SUBMITTED) throw new ResponseError(409, IepErrorMessage.EVIDENCE_LOCKED);
        evidence ??= await tx.iepWeeklyEvidence.create({ data: { student_id: plan.student_id, plan_id: plan.id, week_starting: parseIsoDate(request.week_starting), author_id: principal.user.id }, select: { id: true, status: true } });
        const version = goal.versions[0]!;
        const entryKey = { evidence_id_goal_id: { evidence_id: evidence.id, goal_id: goal.id } };
        const held = await tx.iepEvidenceEntry.findUnique({ where: entryKey, select: { id: true, achievement_confirmed: true } });
        if (held) await tx.iepEvidenceEntry.update({ where: entryKey, data: { score, achievement_confirmed: (achieved ?? held.achievement_confirmed) && score >= LIMITS.IEP_ACHIEVED_SCORE_MIN, goal_version_id: version.id, goal_lifecycle_version: goal.lifecycle_version, author_id: principal.user.id } });
        else await tx.iepEvidenceEntry.create({ data: { evidence_id: evidence.id, goal_id: goal.id, goal_version_id: version.id, goal_lifecycle_version: goal.lifecycle_version, score, achievement_confirmed: achieved === true, strategy_support: version.strategy_support.slice(0, LIMITS.IEP_EVIDENCE_TEXT_MAX), response_outcome: "", author_id: principal.user.id } });
        touched.add(evidence.id);
      }
      for (const id of touched) {
        await tx.iepWeeklyEvidence.update({ where: { id }, data: { version: { increment: 1 } } });
        await recordVersion(tx, id, IepEvidenceVersionAction.SAVED, principal);
      }
    });
    return { scored: goals.length };
  }
}
