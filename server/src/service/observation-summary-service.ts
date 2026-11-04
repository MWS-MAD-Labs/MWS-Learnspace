import { LIMITS } from "../constants/limits";
import { ObservationStatus, type Prisma } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import type { ObservationSummaryResponse, ObservationSummaryTeacher, ObservationWeekCount } from "../model/observation-model";
import { SCHOOL_TIME_ZONE, SCHOOL_UTC_OFFSET } from "../constants/attendance";
import { addDays, parseIsoDate, todayIn, weekStartOf } from "../utils/date";
import { ObservationAccessService } from "./observation-access-service";

const OPEN: ObservationStatus[] = [ObservationStatus.PENDING, ObservationStatus.IN_PROGRESS];

const emptyByStatus = (): Record<ObservationStatus, number> => ({
  [ObservationStatus.PENDING]: 0,
  [ObservationStatus.IN_PROGRESS]: 0,
  [ObservationStatus.COMPLETED]: 0,
  [ObservationStatus.CANCELLED]: 0,
});

// The weeks of the trend, oldest first, and how many observations were completed in each (Jakarta days, Monday to Sunday).
function weekCounts(todayIso: string, completedAt: readonly Date[]): ObservationWeekCount[] {
  const thisWeek = weekStartOf(todayIso);
  const weeks = Array.from({ length: LIMITS.OBSERVATION_TREND_WEEKS }, (_, index) => addDays(thisWeek, (index - LIMITS.OBSERVATION_TREND_WEEKS + 1) * 7));
  const counts = new Map(weeks.map((week) => [week, 0]));
  for (const moment of completedAt) {
    const week = weekStartOf(todayIn(SCHOOL_TIME_ZONE, moment));
    if (counts.has(week)) counts.set(week, counts.get(week)! + 1);
  }
  return weeks.map((week_start) => ({ week_start, completed: counts.get(week_start)! }));
}

// A coordinator's view of the observations in their unit scope. The route checks observation.manage.
export class ObservationSummaryService {
  static async summary(principal: AuthPrincipal): Promise<ObservationSummaryResponse> {
    const reach = await ObservationAccessService.assignmentWhere(principal);
    const today = parseIsoDate(todayIn(SCHOOL_TIME_ZONE));
    const weekEnd = parseIsoDate(addDays(todayIn(SCHOOL_TIME_ZONE), LIMITS.OBSERVATION_DUE_SOON_DAYS));
    const open: Prisma.ObservationAssignmentWhereInput = { AND: [reach, { status: { in: OPEN } }] };
    const overdue: Prisma.ObservationAssignmentWhereInput = { AND: [open, { due_date: { lt: today } }] };
    const unit = await ObservationAccessService.unitStudentWhere(principal);
    const todayIso = todayIn(SCHOOL_TIME_ZONE);
    const trendStart = new Date(`${addDays(weekStartOf(todayIso), -(LIMITS.OBSERVATION_TREND_WEEKS - 1) * 7)}T00:00:00${SCHOOL_UTC_OFFSET}`);

    const [statuses, overdueCount, dueSoon, perTeacher, overduePerTeacher, withoutAssignment, completed] = await Promise.all([
      prismaClient.observationAssignment.groupBy({ by: ["status"], where: reach, _count: { _all: true } }),
      prismaClient.observationAssignment.count({ where: overdue }),
      prismaClient.observationAssignment.count({ where: { AND: [open, { due_date: { gte: today, lte: weekEnd } }] } }),
      prismaClient.observationAssignment.groupBy({
        by: ["assigned_to_person_id", "assigned_to_name", "assigned_to_email", "status"],
        where: reach,
        _count: { _all: true },
      }),
      prismaClient.observationAssignment.groupBy({ by: ["assigned_to_person_id"], where: overdue, _count: { _all: true } }),
      prismaClient.student.count({
        where: {
          ...(unit ?? {}),
          is_active: true,
          supports: { some: {} },
          observation_assignments: { none: { status: { not: ObservationStatus.CANCELLED } } },
        },
      }),
      prismaClient.observationAssignment.findMany({
        where: { AND: [reach, { status: ObservationStatus.COMPLETED, completed_at: { gte: trendStart } }] },
        select: { completed_at: true },
      }),
    ]);

    const byStatus = emptyByStatus();
    for (const row of statuses) byStatus[row.status] = row._count._all;

    const late = new Map(overduePerTeacher.map((row) => [row.assigned_to_person_id, row._count._all]));
    const teachers = new Map<string, ObservationSummaryTeacher>();
    for (const row of perTeacher) {
      const teacher = teachers.get(row.assigned_to_person_id) ?? {
        person_id: row.assigned_to_person_id,
        name: row.assigned_to_name,
        email: row.assigned_to_email,
        pending: 0,
        in_progress: 0,
        overdue: late.get(row.assigned_to_person_id) ?? 0,
        completed: 0,
      };
      if (row.status === ObservationStatus.PENDING) teacher.pending += row._count._all;
      if (row.status === ObservationStatus.IN_PROGRESS) teacher.in_progress += row._count._all;
      if (row.status === ObservationStatus.COMPLETED) teacher.completed += row._count._all;
      teachers.set(row.assigned_to_person_id, teacher);
    }
    // Teachers with nothing open are not a workload; the busiest come first.
    const busy = [...teachers.values()]
      .filter((teacher) => teacher.pending + teacher.in_progress + teacher.completed > 0)
      .sort((a, b) => b.pending + b.in_progress - (a.pending + a.in_progress) || b.overdue - a.overdue || a.name.localeCompare(b.name));

    return {
      by_status: byStatus,
      overdue: overdueCount,
      due_this_week: dueSoon,
      students_without_assignment: withoutAssignment,
      teachers: busy.slice(0, LIMITS.OBSERVATION_SUMMARY_TEACHERS_MAX),
      truncated: busy.length > LIMITS.OBSERVATION_SUMMARY_TEACHERS_MAX,
      completed_per_week: weekCounts(todayIso, completed.flatMap((row) => (row.completed_at ? [row.completed_at] : []))),
    };
  }
}
