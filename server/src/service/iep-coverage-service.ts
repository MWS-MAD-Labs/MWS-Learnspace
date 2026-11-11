import { SCHOOL_TIME_ZONE } from "../constants/attendance";
import { IepCoverageStatus, IepErrorMessage } from "../constants/iep";
import { ResponseError } from "../error/response-error";
import { AttendanceStatus, IepAction, IepEvidenceStatus, IepReportType } from "../generated/prisma/client";
import { LIMITS } from "../constants/limits";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import type { IepCoverageResponse, IepCoverageWeek, IepIncompleteAllowance } from "../model/iep-report-model";
import { addDays, formatIsoDate, mondayOf, parseIsoDate, schoolDaysBetween, todayIn } from "../utils/date";
import { reportPeriod, type ReportPeriod } from "../utils/iep-report-period";
import type { IepReportAllowRequest, IepReportCoverageQuery } from "../validation/iep-report-validation";
import { IepAccessService } from "./iep-access-service";

const SCHOOL_WEEK_LAST_DAY = 4;
const WEEK_SPAN_DAYS = 6;
// A day the student was away for a reason the school accepts.
const EXCUSED = [AttendanceStatus.SICK, AttendanceStatus.EXCUSED_ABSENCE];
// Weeks that still have to be written. Everything else is not asked for.
const OWED = [IepCoverageStatus.DRAFT, IepCoverageStatus.MISSING];
// The weeks a report counts: written, started, or still owed.
const ASKED = [IepCoverageStatus.SUBMITTED, IepCoverageStatus.DRAFT, IepCoverageStatus.MISSING];

// The Mondays whose week belongs to a period: the same rule that counts evidence for a report.
function mondaysIn(period: ReportPeriod): string[] {
  const mondays: string[] = [];
  for (let monday = mondayOf(period.start); monday <= period.end; monday = addDays(monday, 7)) if (monday >= period.start) mondays.push(monday);
  return mondays;
}

// Which weeks of a period a student still owes evidence for. A week is asked for when school is held, a goal is in
// effect, the plan was ready, and the student was not away every school day for a reason the school accepts.
export class IepCoverageService {
  static async get(studentId: string, query: IepReportCoverageQuery, principal: AuthPrincipal): Promise<IepCoverageResponse> {
    await IepAccessService.assertCanRead(studentId, principal);
    const period = await reportPeriod(query.report_type, query.period_start);
    return IepCoverageService.forPeriod(studentId, query.report_type, period);
  }

  static async forPeriod(studentId: string, type: IepReportType, period: ReportPeriod): Promise<IepCoverageResponse> {
    const weeks = await IepCoverageService.weeks(studentId, period);
    const periodEnded = period.end < todayIn(SCHOOL_TIME_ZONE);
    const complete = periodEnded && weeks.some((week) => week.status === IepCoverageStatus.SUBMITTED) && !weeks.some((week) => OWED.includes(week.status));
    const allowance = type === IepReportType.WEEKLY ? null : await IepCoverageService.allowanceOf(studentId, type, period.start);
    return { report_type: type, period_start: period.start, period_end: period.end, period_ended: periodEnded, complete, weeks, incomplete_allowance: allowance };
  }

  // The coordinator's permission to build the report of a period before every week was written, if there is one.
  static async allowanceOf(studentId: string, type: IepReportType, periodStart: string): Promise<IepIncompleteAllowance | null> {
    const row = await prismaClient.iepIncompleteAllowance.findUnique({
      where: { student_id_report_type_period_start: { student_id: studentId, report_type: type, period_start: parseIsoDate(periodStart) } },
      select: { reason: true, created_at: true, granted_by: { select: { email: true } } },
    });
    return row ? { reason: row.reason, granted_by: row.granted_by.email, granted_at: row.created_at.toISOString() } : null;
  }

  // The coordinator lets the SE teacher go on before every week was written, and says why. It needs a period that is over,
  // a week that was written, and a week that was not; saying it again changes the reason.
  static async allow(studentId: string, request: IepReportAllowRequest, principal: AuthPrincipal): Promise<IepCoverageResponse> {
    await IepAccessService.assertCanGuide(studentId, principal);
    if (request.report_type === IepReportType.WEEKLY) throw new ResponseError(400, IepErrorMessage.ALLOWANCE_WEEKLY);
    const period = await reportPeriod(request.report_type, request.period_start);
    const { weeks, period_ended: ended } = await IepCoverageService.forPeriod(studentId, request.report_type, period);
    if (!ended) throw new ResponseError(409, IepErrorMessage.REPORT_PERIOD_NOT_ENDED);
    const written = weeks.some((week) => week.status === IepCoverageStatus.SUBMITTED);
    if (!written || !weeks.some((week) => OWED.includes(week.status))) throw new ResponseError(409, IepErrorMessage.ALLOWANCE_NOT_NEEDED);
    const where = { student_id_report_type_period_start: { student_id: studentId, report_type: request.report_type, period_start: parseIsoDate(period.start) } };
    await prismaClient.iepIncompleteAllowance.upsert({
      where,
      create: { student_id: studentId, report_type: request.report_type, period_start: parseIsoDate(period.start), reason: request.reason, granted_by_id: principal.user.id },
      update: { reason: request.reason, granted_by_id: principal.user.id },
    });
    await IepCoverageService.note(studentId, IepAction.INCOMPLETE_ALLOWED, `${request.report_type} ${period.start}: ${request.reason}`, principal);
    return IepCoverageService.forPeriod(studentId, request.report_type, period);
  }

  // Takes the permission back. A report that was already built keeps its standing; only the next build is affected.
  static async revoke(studentId: string, query: IepReportCoverageQuery, principal: AuthPrincipal): Promise<IepCoverageResponse> {
    await IepAccessService.assertCanGuide(studentId, principal);
    const period = await reportPeriod(query.report_type, query.period_start);
    const removed = await prismaClient.iepIncompleteAllowance.deleteMany({ where: { student_id: studentId, report_type: query.report_type, period_start: parseIsoDate(period.start) } });
    if (removed.count > 0) await IepCoverageService.note(studentId, IepAction.INCOMPLETE_REVOKED, `${query.report_type} ${period.start}`, principal);
    return IepCoverageService.forPeriod(studentId, query.report_type, period);
  }

  private static note(studentId: string, action: IepAction, reason: string, principal: AuthPrincipal) {
    return prismaClient.iepChange.create({ data: { student_id: studentId, action, reason: reason.slice(0, LIMITS.IEP_REASON_MAX), changed_by_id: principal.user.id } });
  }

  // A report of several weeks is made, sent for review and approved once its period ended and every week it asks for is
  // written, unless the coordinator allowed going on without them and said why. With no week submitted at all, the report refuses
  // for that reason instead, so this lets it pass. It returns how many weeks were asked for and written.
  static async assertReady(studentId: string, type: IepReportType, period: ReportPeriod, allowIncomplete = false) {
    const { weeks, period_ended: periodEnded } = await IepCoverageService.forPeriod(studentId, type, period);
    if (!periodEnded) throw new ResponseError(409, IepErrorMessage.REPORT_PERIOD_NOT_ENDED);
    if (!allowIncomplete && weeks.some((week) => OWED.includes(week.status))) throw new ResponseError(409, IepErrorMessage.REPORT_COVERAGE_INCOMPLETE);
    const asked = weeks.filter((week) => ASKED.includes(week.status));
    return { expected: asked.length, written: asked.filter((week) => week.status === IepCoverageStatus.SUBMITTED).length, owed: weeks.some((week) => OWED.includes(week.status)) };
  }

  // The same, for a report that exists. A weekly report asks for one submitted week and needs nothing more. A report made on
  // purpose before every week was written keeps that standing, the period still has to be over.
  static async assertReportReady(report: { student_id: string; report_type: IepReportType; period_start: Date; period_end: Date; versions?: { snapshot: unknown }[] }) {
    if (report.report_type === IepReportType.WEEKLY) return;
    const incomplete = Boolean((report.versions?.[0]?.snapshot as { incomplete?: unknown } | undefined)?.incomplete);
    await IepCoverageService.assertReady(report.student_id, report.report_type, { start: formatIsoDate(report.period_start), end: formatIsoDate(report.period_end) }, incomplete);
  }

  // How many weeks are still empty in the days a deadline was about, for the list of students.
  static async owedWeeks(studentId: string, covers: ReportPeriod): Promise<number> {
    const { weeks } = await IepCoverageService.forPeriod(studentId, IepReportType.MONTHLY, covers);
    return weeks.filter((week) => OWED.includes(week.status)).length;
  }

  // The weeks (Mondays) among a run of weeks that have no school day at all.
  static async noSchoolWeeks(mondays: string[]): Promise<string[]> {
    if (mondays.length === 0) return [];
    const holidays = await IepCoverageService.holidays(mondays[0]!, addDays(mondays[mondays.length - 1]!, WEEK_SPAN_DAYS));
    return mondays.filter((monday) => schoolDaysBetween(monday, addDays(monday, SCHOOL_WEEK_LAST_DAY), holidays).length === 0);
  }

  // The names of the holidays that leave a week without school days; empty when school is held.
  static async holidayNamesOfWeek(week: string): Promise<string[]> {
    const holidays = await IepCoverageService.holidays(week, addDays(week, WEEK_SPAN_DAYS));
    const days = schoolDaysBetween(week, addDays(week, SCHOOL_WEEK_LAST_DAY), holidays);
    return days.length === 0 ? [...new Set(holidays.map((holiday) => holiday.name))] : [];
  }

  private static async holidays(from: string, to: string) {
    const rows = await prismaClient.schoolHoliday.findMany({
      where: { start_date: { lte: parseIsoDate(to) }, end_date: { gte: parseIsoDate(from) } },
      select: { name: true, start_date: true, end_date: true },
    });
    return rows.map((row) => ({ name: row.name, start_date: formatIsoDate(row.start_date), end_date: formatIsoDate(row.end_date) }));
  }

  private static async weeks(studentId: string, period: ReportPeriod): Promise<IepCoverageWeek[]> {
    const mondays = mondaysIn(period);
    if (mondays.length === 0) return [];
    const from = mondays[0]!;
    const lastDay = addDays(mondays[mondays.length - 1]!, WEEK_SPAN_DAYS);
    const [evidence, goals, away, holidays, ready] = await Promise.all([
      prismaClient.iepWeeklyEvidence.findMany({ where: { student_id: studentId, week_starting: { gte: parseIsoDate(from), lte: parseIsoDate(lastDay) } }, select: { week_starting: true, status: true } }),
      prismaClient.iepGoal.findMany({
        where: { plan: { student_id: studentId } },
        select: { achieved_at: true, versions: { orderBy: { version: "desc" }, take: 1, select: { effective_from: true, effective_to: true } } },
      }),
      prismaClient.attendanceRecord.findMany({ where: { student_id: studentId, status: { in: EXCUSED }, date: { gte: parseIsoDate(from), lte: parseIsoDate(lastDay) } }, select: { date: true } }),
      IepCoverageService.holidays(from, lastDay),
      prismaClient.iepChange.findFirst({ where: { action: IepAction.READINESS_CHANGED, plan: { student_id: studentId } }, orderBy: { created_at: "asc" }, select: { created_at: true } }),
    ]);
    const today = todayIn(SCHOOL_TIME_ZONE);
    const written = new Map(evidence.map((row) => [formatIsoDate(row.week_starting), row.status]));
    const awayDays = new Set(away.map((row) => formatIsoDate(row.date)));
    const readyOn = ready ? todayIn(SCHOOL_TIME_ZONE, ready.created_at) : null;
    const spans = goals.flatMap((goal) => {
      const version = goal.versions[0];
      if (!version) return [];
      const end = version.effective_to ? formatIsoDate(version.effective_to) : null;
      const achievedWeek = goal.achieved_at ? mondayOf(todayIn(SCHOOL_TIME_ZONE, goal.achieved_at)) : null;
      return [{ from: formatIsoDate(version.effective_from), to: end, achievedWeek }];
    });

    return mondays.map((monday) => {
      const state = written.get(monday);
      if (state === IepEvidenceStatus.SUBMITTED) return { week_starting: monday, status: IepCoverageStatus.SUBMITTED, note: null };
      if (state === IepEvidenceStatus.DRAFT) return { week_starting: monday, status: IepCoverageStatus.DRAFT, note: null };
      const sunday = addDays(monday, WEEK_SPAN_DAYS);
      if (readyOn !== null && sunday < readyOn) return { week_starting: monday, status: IepCoverageStatus.NOT_READY, note: null };
      const days = schoolDaysBetween(monday, addDays(monday, SCHOOL_WEEK_LAST_DAY), holidays);
      if (days.length === 0) {
        const names = [...new Set(holidays.filter((holiday) => holiday.start_date <= sunday && holiday.end_date >= monday).map((holiday) => holiday.name))];
        return { week_starting: monday, status: IepCoverageStatus.HOLIDAY, note: names.join(", ") || null };
      }
      const hasGoal = spans.some((span) => span.from <= sunday && (span.to === null || span.to >= monday) && (span.achievedWeek === null || monday <= span.achievedWeek));
      if (!hasGoal) return { week_starting: monday, status: IepCoverageStatus.NO_GOAL, note: null };
      if (days.every((day) => awayDays.has(day))) return { week_starting: monday, status: IepCoverageStatus.EXCUSED, note: null };
      if (monday > today) return { week_starting: monday, status: IepCoverageStatus.UPCOMING, note: null };
      return { week_starting: monday, status: IepCoverageStatus.MISSING, note: null };
    });
  }
}
