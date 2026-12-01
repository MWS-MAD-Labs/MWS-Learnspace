import { SCHOOL_TIME_ZONE } from "../constants/attendance";
import { ATTENDANCE_ATTENTION_DAYS, ATTENDANCE_ATTENTION_WINDOW_DAYS, AttentionKind } from "../constants/class-attention";
import { AttendanceStatus, MtssInterventionStatus } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import type { ClassAttentionResponse } from "../model/class-attention-model";
import { Permission } from "../permissions";
import { addDays, parseIsoDate, todayIn } from "../utils/date";
import { ClassAccessService } from "./class-access-service";
import { ClassReportProgressService } from "./class-report-progress-service";

type Reason = ClassAttentionResponse["students"][number]["reasons"][number];

// Who in the class needs a look now, for the Overview: the students at the first level in several subjects, with several unexcused absences lately, or with an
// intervention going. Each reason is read only by someone who may read that part (the reports, the attendance, MTSS): without the permission it is not read at all.
export class ClassAttentionService {
  static async forClass(classId: string, principal: AuthPrincipal): Promise<ClassAttentionResponse> {
    await ClassAccessService.assertActiveClass(classId);
    await ClassAccessService.assertCanSee(classId, principal);
    const { permissions } = principal.user;
    const byStudent = new Map<string, { full_name: string; reasons: Reason[] }>();
    const add = (id: string, full_name: string, reason: Reason) => {
      const row = byStudent.get(id) ?? { full_name, reasons: [] };
      row.reasons.push(reason);
      byStudent.set(id, row);
    };

    if (permissions.includes(Permission.REPORT_READ)) {
      const progress = await ClassReportProgressService.forClass(classId, undefined, principal);
      for (const row of progress.attention) add(row.student.id, row.student.full_name, { kind: AttentionKind.LOW_LEVEL, count: row.subjects.length, detail: row.subjects.join(", ") });
    }

    const access = await ClassAccessService.attendanceAccess(classId, principal);
    if (access.visible) {
      const since = parseIsoDate(addDays(todayIn(SCHOOL_TIME_ZONE), -ATTENDANCE_ATTENTION_WINDOW_DAYS));
      const grouped = await prismaClient.attendanceRecord.groupBy({
        by: ["student_id"],
        where: { class_id: classId, status: AttendanceStatus.UNEXCUSED_ABSENCE, date: { gte: since }, student: { is_active: true, ...(access.visible.all ? {} : { id: { in: [...access.visible.ids] } }) } },
        _count: { _all: true },
      });
      const names = await studentNames(grouped.filter((row) => row._count._all >= ATTENDANCE_ATTENTION_DAYS).map((row) => row.student_id));
      for (const row of grouped.filter((item) => item._count._all >= ATTENDANCE_ATTENTION_DAYS)) add(row.student_id, names.get(row.student_id) ?? "", { kind: AttentionKind.ABSENCE, count: row._count._all, detail: String(row._count._all) });
    }

    if (permissions.includes(Permission.MTSS_READ)) {
      const scope = await ClassAccessService.rosterScope(classId, principal).catch(() => null);
      if (scope) {
        const grouped = await prismaClient.mtssIntervention.groupBy({ by: ["student_id"], where: { class_id: classId, status: MtssInterventionStatus.ACTIVE, student: { is_active: true, ...scope } }, _count: { _all: true } });
        const names = await studentNames(grouped.map((row) => row.student_id));
        for (const row of grouped) add(row.student_id, names.get(row.student_id) ?? "", { kind: AttentionKind.MTSS, count: row._count._all, detail: String(row._count._all) });
      }
    }

    return {
      students: [...byStudent]
        .map(([id, row]) => ({ id, full_name: row.full_name, reasons: row.reasons }))
        .sort((a, b) => b.reasons.length - a.reasons.length || a.full_name.localeCompare(b.full_name)),
    };
  }
}

async function studentNames(ids: string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  return new Map((await prismaClient.student.findMany({ where: { id: { in: ids } }, select: { id: true, full_name: true } })).map((row) => [row.id, row.full_name]));
}
