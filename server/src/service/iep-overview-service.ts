import { SCHOOL_TIME_ZONE } from "../constants/attendance";
import { IepBoardErrorMessage, IepCoverageStatus, IepOverviewReason } from "../constants/iep";
import { LIMITS } from "../constants/limits";
import { ResponseError } from "../error/response-error";
import { IepEvidenceStatus, IepGoalStatus, IepReadiness } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import type { IepOverviewResponse } from "../model/iep-board-model";
import { formatIsoDate, parseIsoDate, todayIn } from "../utils/date";
import type { IepOverviewQuery } from "../validation/iep-validation";
import { IepAccessService } from "./iep-access-service";
import { IepCoverageService } from "./iep-coverage-service";
import { awaitingReportIds } from "./iep-report-review-service";

const COUNTED = [IepCoverageStatus.SUBMITTED, IepCoverageStatus.DRAFT, IepCoverageStatus.MISSING];

// The first and last day of a month written YYYY-MM.
const monthDays = (month: string) => {
  const start = parseIsoDate(`${month}-01`);
  const end = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0));
  return { start, end };
};

// What the SE teacher sees of all the students they handle at once, the same students the list of the IEP reaches. One query at a time.
export class IepOverviewService {
  // The days looked at: the month asked for, the semester asked for, or the semester that holds today (else the latest one).
  private static async period(query: IepOverviewQuery): Promise<{ start: Date; end: Date }> {
    if (query.month) return monthDays(query.month);
    if (query.semester_id) {
      const semester = await prismaClient.semester.findUnique({ where: { id: query.semester_id }, select: { start_date: true, end_date: true } });
      if (!semester) throw new ResponseError(404, IepBoardErrorMessage.INVALID_SEMESTER);
      return { start: semester.start_date, end: semester.end_date };
    }
    const today = parseIsoDate(todayIn(SCHOOL_TIME_ZONE));
    const semesters = await prismaClient.semester.findMany({ orderBy: { start_date: "asc" }, select: { start_date: true, end_date: true } });
    const holding = semesters.find((semester) => semester.start_date <= today && semester.end_date >= today) ?? semesters[semesters.length - 1];
    if (!holding) return { start: today, end: today };
    return { start: holding.start_date, end: holding.end_date };
  }

  static async get(query: IepOverviewQuery, principal: AuthPrincipal): Promise<IepOverviewResponse> {
    const { start, end } = await IepOverviewService.period(query);
    const today = todayIn(SCHOOL_TIME_ZONE);
    const students = await prismaClient.student.findMany({ where: await IepAccessService.reach(principal), select: { id: true, full_name: true }, orderBy: [{ full_name: "asc" }, { id: "asc" }] });
    const ids = students.map((student) => student.id);
    const plans = await prismaClient.iepPlan.findMany({
      where: { student_id: { in: ids }, period_start: { lte: end }, period_end: { gte: start } },
      select: { id: true, student_id: true, period_start: true, period_end: true, weeks: true, readiness: true, closed_at: true },
    });
    const goals = await prismaClient.iepGoal.groupBy({ by: ["status"], where: { plan_id: { in: plans.map((plan) => plan.id) } }, _count: { _all: true } });
    const entries = await prismaClient.iepEvidenceEntry.findMany({
      where: { evidence: { student_id: { in: ids }, status: IepEvidenceStatus.SUBMITTED, week_starting: { gte: start, lte: end } } },
      select: { score: true, evidence: { select: { week_starting: true } } },
    });
    const reports = await prismaClient.iepReport.groupBy({ by: ["report_type", "status"], where: { student_id: { in: ids }, period_start: { gte: start, lte: end } }, _count: { _all: true } });
    const waiting = new Set(
      (await prismaClient.iepReport.findMany({ where: { id: { in: await awaitingReportIds(principal) }, student_id: { in: ids } }, select: { student_id: true } })).map((row) => row.student_id),
    );

    let submitted = 0;
    let expected = 0;
    const overdue = new Set<string>();
    for (const plan of plans) {
      const counted = (await IepCoverageService.forPlan(plan)).weeks.filter((week) => week.week_starting <= today && COUNTED.includes(week.status));
      expected += counted.length;
      submitted += counted.filter((week) => week.status === IepCoverageStatus.SUBMITTED).length;
      if (counted.some((week) => week.status === IepCoverageStatus.MISSING)) overdue.add(plan.student_id);
    }
    const notReady = new Set(plans.filter((plan) => plan.closed_at === null && plan.readiness === IepReadiness.DRAFT && formatIsoDate(plan.period_start) <= today).map((plan) => plan.student_id));

    const byWeek = new Map<string, number[]>();
    const counts = new Map<number, number>();
    for (const entry of entries) {
      const key = formatIsoDate(entry.evidence.week_starting);
      byWeek.set(key, [...(byWeek.get(key) ?? []), entry.score]);
      counts.set(entry.score, (counts.get(entry.score) ?? 0) + 1);
    }
    const attention = students
      .map((student) => ({
        student: { id: student.id, full_name: student.full_name },
        reasons: [
          ...(overdue.has(student.id) ? [IepOverviewReason.OVERDUE_WEEKS] : []),
          ...(notReady.has(student.id) ? [IepOverviewReason.PLAN_NOT_READY] : []),
          ...(waiting.has(student.id) ? [IepOverviewReason.REPORT_WAITING] : []),
        ],
      }))
      .filter((row) => row.reasons.length > 0)
      .slice(0, LIMITS.IEP_OVERVIEW_ATTENTION_MAX);
    const goalCount = (status: IepGoalStatus) => goals.find((row) => row.status === status)?._count._all ?? 0;
    return {
      period: { start: formatIsoDate(start), end: formatIsoDate(end) },
      students: new Set(plans.map((plan) => plan.student_id)).size,
      goals: { active: goalCount(IepGoalStatus.ACTIVE), achieved: goalCount(IepGoalStatus.ACHIEVED) },
      weeks: { submitted, expected },
      reports: reports.map((row) => ({ report_type: row.report_type, status: row.status, count: row._count._all })),
      trend: [...byWeek.entries()]
        .map(([week_starting, scores]) => ({ week_starting, average_score: Math.round((scores.reduce((sum, score) => sum + score, 0) / scores.length) * 100) / 100, scored: scores.length }))
        .sort((a, b) => a.week_starting.localeCompare(b.week_starting)),
      attention,
      distribution: Array.from({ length: LIMITS.IEP_SCORE_MAX - LIMITS.IEP_SCORE_MIN + 1 }, (_, index) => LIMITS.IEP_SCORE_MIN + index).map((score) => ({ score, count: counts.get(score) ?? 0 })),
    };
  }
}
