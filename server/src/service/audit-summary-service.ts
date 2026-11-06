import { SCHOOL_TIME_ZONE, SCHOOL_UTC_OFFSET } from "../constants/attendance";
import { LIMITS } from "../constants/limits";
import { ObservationAction } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuditSummaryResponse } from "../model/audit-summary-model";
import type { AuthPrincipal } from "../model/auth-model";
import { addDays, todayIn, weekStartOf } from "../utils/date";
import { UnitScopeService } from "./unit-scope-service";

const weeksOf = (today: string) => {
  const current = weekStartOf(today);
  return Array.from({ length: LIMITS.OBSERVATION_TREND_WEEKS }, (_, index) => addDays(current, (index - LIMITS.OBSERVATION_TREND_WEEKS + 1) * 7));
};

export class AuditSummaryService {
  static async summary(principal: AuthPrincipal): Promise<AuditSummaryResponse> {
    const today = todayIn(SCHOOL_TIME_ZONE);
    const weeks = weeksOf(today);
    const start = new Date(`${weeks[0]}T00:00:00${SCHOOL_UTC_OFFSET}`);
    const scope = await UnitScopeService.of(principal);
    const classWhere = UnitScopeService.classWhere(scope);
    const [attendance, observations] = await Promise.all([
      prismaClient.attendanceChange.findMany({
        where: { created_at: { gte: start }, record: { class: classWhere } },
        select: { created_at: true, previous_status: true },
      }),
      prismaClient.observationChange.findMany({
        where: { created_at: { gte: start }, assignment: { student: { class: classWhere } } },
        select: { created_at: true, action: true },
      }),
    ]);
    const attendanceCounts = new Map(weeks.map((week) => [week, { submitted: 0, corrected: 0 }]));
    const observationCounts = new Map(weeks.map((week) => [week, { assigned: 0, draft_saved: 0, completed: 0, cancelled: 0, viewed: 0 }]));
    for (const change of attendance) {
      const count = attendanceCounts.get(weekStartOf(todayIn(SCHOOL_TIME_ZONE, change.created_at)));
      if (count) change.previous_status === null ? count.submitted += 1 : count.corrected += 1;
    }
    for (const change of observations) {
      const count = observationCounts.get(weekStartOf(todayIn(SCHOOL_TIME_ZONE, change.created_at)));
      if (!count) continue;
      if (change.action === ObservationAction.ASSIGNED) count.assigned += 1;
      if (change.action === ObservationAction.DRAFT_SAVED) count.draft_saved += 1;
      if (change.action === ObservationAction.COMPLETED) count.completed += 1;
      if (change.action === ObservationAction.CANCELLED) count.cancelled += 1;
      if (change.action === ObservationAction.VIEWED) count.viewed += 1;
    }
    return {
      attendance: weeks.map((week_start) => ({ week_start, ...attendanceCounts.get(week_start)! })),
      observations: weeks.map((week_start) => ({ week_start, ...observationCounts.get(week_start)! })),
    };
  }
}
