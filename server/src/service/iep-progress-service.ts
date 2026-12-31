import { IepCoverageStatus, IepErrorMessage } from "../constants/iep";
import { SCHOOL_TIME_ZONE } from "../constants/attendance";
import { ResponseError } from "../error/response-error";
import { IepEvidenceStatus, IepGoalStatus } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import type { IepProgressResponse, IepStudentProgressResponse } from "../model/iep-model";
import { addDays, formatIsoDate, todayIn } from "../utils/date";
import { weekOfDay } from "../utils/iep-calendar";
import { splitPoints } from "../utils/iep-points";
import { IepAccessService } from "./iep-access-service";
import { IepCoverageService } from "./iep-coverage-service";
import { awaitingReportIds } from "./iep-report-review-service";
import { goalNumberOf, goalNumbersOf } from "./iep-goal-number";
import { shortGoalPlacesOf } from "./iep-short-goal";
import { IepWeekService } from "./iep-week-service";

// Weeks a student owes or has written; the others are not asked for.
const COUNTED = [IepCoverageStatus.SUBMITTED, IepCoverageStatus.DRAFT, IepCoverageStatus.MISSING];

// How the goals went: the weeks they were picked for and scored in, and a few counts.
export class IepProgressService {
  // The progress of a student: the goals of every plan, those carried on counted as one, with the weeks each was picked for and the score of each
  // week sent, and the weeks with the semester and month they count for. One query at a time.
  static async forStudent(studentId: string, principal: AuthPrincipal): Promise<IepStudentProgressResponse> {
    await IepAccessService.assertCanRead(studentId, principal);
    const plans = await prismaClient.iepPlan.findMany({ where: { student_id: studentId }, orderBy: { period_start: "asc" }, select: { id: true, student_id: true, period_start: true, period_end: true, weeks: true } });
    const goals = await prismaClient.iepGoal.findMany({
      where: { plan: { student_id: studentId } },
      orderBy: [{ created_at: "asc" }, { id: "asc" }],
      select: { id: true, origin_goal_id: true, status: true, versions: { orderBy: { version: "desc" }, take: 1, select: { goal_text: true, short_goal_id: true } } },
    });
    const picks = await prismaClient.iepWeekGoal.findMany({ where: { plan: { student_id: studentId } }, select: { goal_id: true, week_starting: true } });
    // A week written before goals were picked holds the goals it was written about.
    const entries = await prismaClient.iepEvidenceEntry.findMany({
      where: { goal: { plan: { student_id: studentId } } },
      select: { goal_id: true, score: true, evidence: { select: { week_starting: true, status: true } } },
    });
    const semesters = await prismaClient.semester.findMany({ orderBy: { start_date: "asc" }, select: { id: true, name: true, start_date: true, end_date: true } });
    const places = await shortGoalPlacesOf(prismaClient, studentId);
    const numbers = await goalNumbersOf(prismaClient, studentId);
    const calendar = await IepWeekService.calendar(prismaClient);

    const chainOf = new Map(goals.map((goal) => [goal.id, goal.origin_goal_id ?? goal.id]));
    const series = new Map<string, { goal: (typeof goals)[number]; weeks: Set<string>; points: Map<string, number> }>();
    for (const goal of goals) {
      const before = series.get(chainOf.get(goal.id)!);
      // The latest goal of the chain speaks for it: its words and whether it was reached.
      series.set(chainOf.get(goal.id)!, { goal, weeks: before?.weeks ?? new Set(), points: before?.points ?? new Map() });
    }
    const seriesOf = (goalId: string) => series.get(chainOf.get(goalId)!);
    for (const pick of picks) seriesOf(pick.goal_id)?.weeks.add(formatIsoDate(pick.week_starting));
    for (const entry of entries) {
      const week = formatIsoDate(entry.evidence.week_starting);
      seriesOf(entry.goal_id)?.weeks.add(week);
      if (entry.evidence.status === IepEvidenceStatus.SUBMITTED) seriesOf(entry.goal_id)?.points.set(week, entry.score);
    }

    const rows = [...series.entries()].flatMap(([chain, { goal, weeks, points }]) => {
      const version = goal.versions[0];
      const place = version?.short_goal_id ? places.get(version.short_goal_id) : undefined;
      // Taken out of the Plan IEP before any week held it: it can no longer be picked, so there is nothing to follow.
      if (version?.short_goal_id && !place && weeks.size === 0) return [];
      return [{
        chain_id: chain,
        goal_id: goal.id,
        number: goalNumberOf(numbers, goal),
        short_number: place?.number ?? null,
        semester_id: place?.semester_id ?? null,
        goal_text: splitPoints(version?.goal_text ?? "")[0] ?? "",
        status: goal.status,
        weeks: [...weeks].sort(),
        points: [...points.entries()].map(([week_starting, score]) => ({ week_starting, score })).sort((a, b) => a.week_starting.localeCompare(b.week_starting)),
      }];
    });

    const today = todayIn(SCHOOL_TIME_ZONE);
    const used = new Set(rows.flatMap((row) => row.weeks));
    const states = new Map<string, IepCoverageStatus | null>([...used].map((week) => [week, null]));
    for (const plan of plans) {
      for (const week of (await IepCoverageService.forPlan(plan)).weeks) if (week.week_starting <= today || used.has(week.week_starting)) states.set(week.week_starting, week.status);
    }
    const holding = (day: string) => semesters.find((semester) => formatIsoDate(semester.start_date) <= day && day <= formatIsoDate(semester.end_date));
    const weeks = [...states.entries()]
      .map(([week_starting, status]) => ({
        week_starting,
        month: weekOfDay(calendar.weeks, week_starting)?.month ?? week_starting.slice(0, 7),
        // An old week may begin just before its semester does.
        semester_id: (holding(week_starting) ?? holding(addDays(week_starting, 6)))?.id ?? null,
        asked: week_starting <= today && status !== null && COUNTED.includes(status),
        submitted: status === IepCoverageStatus.SUBMITTED,
      }))
      .sort((a, b) => a.week_starting.localeCompare(b.week_starting));
    const shown = new Set([...weeks.map((week) => week.semester_id), ...rows.map((row) => row.semester_id)]);
    return {
      goals: rows.sort((a, b) => a.number - b.number),
      semesters: semesters.filter((semester) => shown.has(semester.id)).map((semester) => ({ id: semester.id, name: semester.name, start_date: formatIsoDate(semester.start_date), end_date: formatIsoDate(semester.end_date) })),
      weeks,
    };
  }

  static async get(planId: string, principal: AuthPrincipal): Promise<IepProgressResponse> {
    const plan = await prismaClient.iepPlan.findUnique({ where: { id: planId }, select: { id: true, student_id: true, period_start: true, period_end: true, weeks: true } });
    if (!plan) throw new ResponseError(404, IepErrorMessage.PLAN_NOT_FOUND);
    await IepAccessService.assertCanRead(plan.student_id, principal);
    const [goals, entries, awaiting] = await Promise.all([
      prismaClient.iepGoal.findMany({
        where: { plan_id: planId },
        orderBy: { created_at: "asc" },
        select: { id: true, origin_goal_id: true, status: true, versions: { orderBy: { version: "desc" }, take: 1, select: { goal_text: true } } },
      }),
      prismaClient.iepEvidenceEntry.findMany({
        where: { goal: { plan_id: planId }, evidence: { status: IepEvidenceStatus.SUBMITTED } },
        select: { goal_id: true, score: true, evidence: { select: { week_starting: true } } },
      }),
      prismaClient.iepReport.count({ where: { student_id: plan.student_id, id: { in: await awaitingReportIds(principal) } } }),
    ]);

    const numbers = await goalNumbersOf(prismaClient, plan.student_id);
    const byGoal = new Map<string, { week_starting: string; score: number }[]>();
    for (const entry of entries) {
      const points = byGoal.get(entry.goal_id) ?? [];
      points.push({ week_starting: formatIsoDate(entry.evidence.week_starting), score: entry.score });
      byGoal.set(entry.goal_id, points);
    }

    // The weeks of the plan up to this week: how many were written and how many are asked for.
    const today = todayIn(SCHOOL_TIME_ZONE);
    const counted = (await IepCoverageService.forPlan(plan)).weeks.filter((week) => week.week_starting <= today && COUNTED.includes(week.status));

    return {
      goals: goals.map((goal) => ({
        goal_id: goal.id,
        number: goalNumberOf(numbers, goal),
        goal_text: splitPoints(goal.versions[0]?.goal_text ?? "")[0] ?? "",
        status: goal.status,
        points: (byGoal.get(goal.id) ?? []).sort((a, b) => a.week_starting.localeCompare(b.week_starting)),
      })),
      summary: {
        active_goals: goals.filter((goal) => goal.status === IepGoalStatus.ACTIVE).length,
        achieved_goals: goals.filter((goal) => goal.status === IepGoalStatus.ACHIEVED).length,
        weeks_submitted: counted.filter((week) => week.status === IepCoverageStatus.SUBMITTED).length,
        weeks_expected: counted.length,
        reports_awaiting_review: awaiting,
      },
    };
  }
}
