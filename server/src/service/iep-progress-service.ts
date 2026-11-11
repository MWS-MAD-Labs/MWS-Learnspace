import { IepCoverageStatus } from "../constants/iep";
import { SCHOOL_TIME_ZONE } from "../constants/attendance";
import { LIMITS } from "../constants/limits";
import { IepEvidenceStatus, IepGoalStatus, IepReportType } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import type { IepProgressResponse } from "../model/iep-model";
import { addDays, formatIsoDate, mondayOf, parseIsoDate, todayIn } from "../utils/date";
import { splitPoints } from "../utils/iep-points";
import { IepAccessService } from "./iep-access-service";
import { IepCoverageService } from "./iep-coverage-service";
import { reviewStatusesOf } from "./iep-report-review-service";

const WEEK_DAYS = 7;
// Weeks a student owes or has written; the others are not asked for.
const COUNTED = [IepCoverageStatus.SUBMITTED, IepCoverageStatus.DRAFT, IepCoverageStatus.MISSING];

// What the overview of a student shows: how each goal scored week by week, and a few counts.
export class IepProgressService {
  static async get(studentId: string, principal: AuthPrincipal): Promise<IepProgressResponse> {
    await IepAccessService.assertCanRead(studentId, principal);
    const today = todayIn(SCHOOL_TIME_ZONE);
    const thisMonday = mondayOf(today);
    const since = addDays(thisMonday, -WEEK_DAYS * (LIMITS.IEP_PROGRESS_WEEKS - 1));
    const [goals, entries, awaiting] = await Promise.all([
      prismaClient.iepGoal.findMany({
        where: { plan: { student_id: studentId } },
        orderBy: { created_at: "asc" },
        select: { id: true, status: true, versions: { orderBy: { version: "desc" }, take: 1, select: { goal_text: true } } },
      }),
      prismaClient.iepEvidenceEntry.findMany({
        where: { goal: { plan: { student_id: studentId } }, evidence: { status: IepEvidenceStatus.SUBMITTED, week_starting: { gte: parseIsoDate(since) } } },
        select: { goal_id: true, score: true, evidence: { select: { week_starting: true } } },
      }),
      prismaClient.iepReport.count({ where: { student_id: studentId, status: { in: reviewStatusesOf(principal) } } }),
    ]);

    const byGoal = new Map<string, { week_starting: string; score: number }[]>();
    for (const entry of entries) {
      const points = byGoal.get(entry.goal_id) ?? [];
      points.push({ week_starting: formatIsoDate(entry.evidence.week_starting), score: entry.score });
      byGoal.set(entry.goal_id, points);
    }

    const weeks = await IepProgressService.semesterWeeks(studentId, today);

    return {
      goals: goals.map((goal) => ({
        goal_id: goal.id,
        goal_text: splitPoints(goal.versions[0]?.goal_text ?? "")[0] ?? "",
        status: goal.status,
        points: (byGoal.get(goal.id) ?? []).sort((a, b) => a.week_starting.localeCompare(b.week_starting)),
      })),
      summary: {
        active_goals: goals.filter((goal) => goal.status === IepGoalStatus.ACTIVE).length,
        achieved_goals: goals.filter((goal) => goal.status === IepGoalStatus.ACHIEVED).length,
        weeks_submitted: weeks?.submitted ?? null,
        weeks_expected: weeks?.expected ?? null,
        reports_awaiting_review: awaiting,
      },
    };
  }

  // The weeks of the semester that includes the day, up to its week: how many were written and how many are asked for.
  // Null when the day is in no semester.
  static async semesterWeeks(studentId: string, today: string): Promise<{ submitted: number; expected: number } | null> {
    const semester = await prismaClient.semester.findFirst({ where: { start_date: { lte: parseIsoDate(today) }, end_date: { gte: parseIsoDate(today) } }, select: { start_date: true, end_date: true } });
    if (!semester) return null;
    const period = { start: formatIsoDate(semester.start_date), end: formatIsoDate(semester.end_date) };
    const thisMonday = mondayOf(today);
    const weeks = (await IepCoverageService.forPeriod(studentId, IepReportType.SEMESTER, period)).weeks.filter((week) => week.week_starting <= thisMonday && COUNTED.includes(week.status));
    return { submitted: weeks.filter((week) => week.status === IepCoverageStatus.SUBMITTED).length, expected: weeks.length };
  }
}
