import { IepNarrativeStatus, IepReportStatus, IepReportType, IepWeekPlanStatus, type Prisma } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import { shortGoalLinksOf } from "./iep-short-goal";
import { buildSnapshot, buildSummarySnapshot, coverageHash, summaryHash, type IepReportSnapshot } from "../model/iep-report-model";
import { formatIsoDate, parseIsoDate } from "../utils/date";
import { summaryWindowsOf, type SummaryWindow } from "../utils/iep-calendar";
import { planUnits } from "../utils/iep-plan-period";
import { serializable } from "../utils/iep-transaction";
import { IepCoverageService } from "./iep-coverage-service";
import { approvedPlanVersionIds, IN_REVIEW, loadCoverage, reportCoreSelect, staleIds, type ReportCore } from "./iep-report-query";
import { goalNumbersOf } from "./iep-goal-number";
import { IepReportDeliveryService } from "./iep-report-delivery-service";
import { IepWeekService } from "./iep-week-service";
import { isDeliveredBySchedule } from "../constants/iep";

type Version = { snapshot: Prisma.InputJsonValue; coverage_hash: string; generated_by_id: string; generated_at: Date };

// Stores a built report. A report nobody has sent yet is changed where it stands, so its version does not pile up; one that was
// reviewed or approved gets a new version and starts over as generated.
async function store(tx: Prisma.TransactionClient, existing: ReportCore | null, base: Prisma.IepReportUncheckedCreateWithoutVersionsInput, version: Version) {
  if (!existing) {
    await tx.iepReport.create({ data: { ...base, versions: { create: { version_number: 1, ...version } } } });
    return;
  }
  if (existing.status === IepReportStatus.GENERATED) {
    await tx.iepReportVersion.update({ where: { id: existing.versions[0]!.id }, data: version });
    await tx.iepReport.update({ where: { id: existing.id }, data: { period_end: base.period_end, version: { increment: 1 } } });
    return;
  }
  await tx.iepReport.update({
    where: { id: existing.id },
    data: { status: IepReportStatus.GENERATED, period_end: base.period_end, version: { increment: 1 }, versions: { create: { version_number: existing.versions[0]!.version_number + 1, ...version } } },
  });
  // Its narrative starts over with it: no card is done and nobody has approved, so it is written and sent again.
  await tx.iepNarrativeApproval.deleteMany({ where: { narrative: { report_id: existing.id } } });
  await tx.iepNarrativeSection.updateMany({ where: { narrative: { report_id: existing.id } }, data: { done_at: null } });
  await tx.iepNarrative.updateMany({ where: { report_id: existing.id }, data: { status: IepNarrativeStatus.DRAFT, review_phase: 0, version: { increment: 1 } } });
}

// Reports are made by the system as the work is done: the weekly one when the week is submitted, the monthly, mid semester and
// semester ones from the weekly reports the coordinator approved. Nobody asks for them, and the SE teacher only sends them for review.
export class IepReportAutomationService {
  // Whether a weekly report is approved with its plan. The tests of the review that the API still holds for a weekly report turn it off.
  static settling = true;

  // Builds or builds again the weekly report of a plan from its submitted evidence. Returns whether it wrote one. A report in
  // review, or one whose evidence did not change, is left as it is.
  // A plan holds the weeks of a month and each week has its report: `week` is the first day of the one to build, the first week of the plan
  // when it is left out.
  static async syncWeekly(planId: string, generatedById: string, week?: string): Promise<boolean> {
    const plan = await prismaClient.iepPlan.findUnique({ where: { id: planId }, select: { id: true, student_id: true, period_start: true, period_end: true, weeks: true } });
    if (!plan) return false;
    const units = planUnits(formatIsoDate(plan.period_start), formatIsoDate(plan.period_end), plan.weeks);
    const unit = week ? units.find((item) => item.start === week) : units[0];
    if (!unit) return false;
    const [from, to] = [parseIsoDate(unit.start), parseIsoDate(unit.end)];
    const counts = await IepCoverageService.counts(plan.id, unit.start);
    const now = new Date();
    return serializable(async (tx) => {
      const student = await tx.student.findUnique({ where: { id: plan.student_id }, select: { id: true, full_name: true } });
      if (!student) return false;
      const existing = await tx.iepReport.findUnique({ where: { student_id_report_type_period_start: { student_id: plan.student_id, report_type: IepReportType.WEEKLY, period_start: from } }, select: reportCoreSelect });
      if (existing && IN_REVIEW.includes(existing.status)) return false;
      const entries = await loadCoverage(tx, plan.student_id, { start: from, end: to });
      if (entries.length === 0) return false;
      if (existing && !(await staleIds(tx, [existing])).has(existing.id)) return false;
      const period = { start: unit.start, end: unit.end };
      const snapshot = buildSnapshot({ id: student.id, full_name: student.full_name }, IepReportType.WEEKLY, period, entries, now, counts, await goalNumbersOf(tx, plan.student_id), await shortGoalLinksOf(tx, plan.student_id));
      const version = { snapshot: snapshot as unknown as Prisma.InputJsonValue, coverage_hash: coverageHash(entries), generated_by_id: generatedById, generated_at: now };
      await store(tx, existing, { student_id: plan.student_id, plan_id: plan.id, report_type: IepReportType.WEEKLY, period_start: from, period_end: to }, version);
      return true;
    });
  }

  // The weekly report is approved with the plan of its week: once the evidence of the week was submitted (the report exists) and the coordinator approved
  // the plan of the week, in either order. Its narrative is the notes written in the week, so no review of its own is held. Returns whether it was approved.
  static async settleWeekly(planId: string, week: string): Promise<boolean> {
    if (!IepReportAutomationService.settling) return false;
    const plan = await prismaClient.iepPlan.findUnique({ where: { id: planId }, select: { student_id: true } });
    if (!plan) return false;
    const from = parseIsoDate(week);
    const report = await prismaClient.iepReport.findUnique({ where: { student_id_report_type_period_start: { student_id: plan.student_id, report_type: IepReportType.WEEKLY, period_start: from } }, select: { id: true, status: true, period_end: true } });
    const row = await prismaClient.iepWeekPlan.findUnique({ where: { plan_id_week_starting: { plan_id: planId, week_starting: from } }, select: { status: true } });
    if (!report || row?.status !== IepWeekPlanStatus.APPROVED) return false;
    if (report.status !== IepReportStatus.GENERATED && report.status !== IepReportStatus.REVISION_REQUESTED) return false;
    await serializable(async (tx) => {
      const delivery = isDeliveredBySchedule(IepReportType.WEEKLY) ? IepReportDeliveryService.scheduled(report.period_end) : {};
      await tx.iepReport.update({ where: { id: report.id }, data: { status: IepReportStatus.APPROVED, version: { increment: 1 }, ...delivery } });
      await tx.iepNarrative.updateMany({ where: { report_id: report.id }, data: { status: IepNarrativeStatus.APPROVED } });
    });
    return true;
  }

  // Builds or builds again the running monthly, mid semester and semester reports of a student that the days of their approved
  // weekly reports count toward. Returns how many it wrote.
  static async syncStudent(studentId: string): Promise<number> {
    const approved = await prismaClient.iepReport.findMany({
      where: { student_id: studentId, report_type: IepReportType.WEEKLY, status: IepReportStatus.APPROVED, plan_id: { not: null } },
      select: { period_start: true },
    });
    if (approved.length === 0) return 0;
    const calendar = await IepWeekService.calendar(prismaClient);
    const windows = new Map<string, SummaryWindow>();
    for (const report of approved) {
      for (const window of summaryWindowsOf(formatIsoDate(report.period_start), calendar.weeks, calendar.semesters)) windows.set(`${window.type}:${window.start}`, window);
    }
    let written = 0;
    for (const window of windows.values()) if (await IepReportAutomationService.syncWindow(studentId, window)) written += 1;
    return written;
  }

  // The job: every student with an approved weekly report in the school year. Safe to run again, a summary that is current is left.
  static async run(): Promise<number> {
    // Weekly reports built before their week plan was approved are approved now.
    const waiting = await prismaClient.iepReport.findMany({ where: { report_type: IepReportType.WEEKLY, status: { in: [IepReportStatus.GENERATED, IepReportStatus.REVISION_REQUESTED] }, plan_id: { not: null } }, select: { plan_id: true, period_start: true } });
    for (const report of waiting) await IepReportAutomationService.settleWeekly(report.plan_id!, formatIsoDate(report.period_start));
    const year = await prismaClient.academicYear.findFirst({ where: { is_active: true }, select: { start_date: true } });
    const rows = await prismaClient.iepReport.findMany({
      where: { report_type: IepReportType.WEEKLY, status: IepReportStatus.APPROVED, ...(year ? { period_start: { gte: year.start_date } } : {}) },
      select: { student_id: true },
      distinct: ["student_id"],
    });
    let written = 0;
    for (const row of rows) written += await IepReportAutomationService.syncStudent(row.student_id);
    return written;
  }

  private static async syncWindow(studentId: string, window: SummaryWindow): Promise<boolean> {
    const start = parseIsoDate(window.start);
    const end = parseIsoDate(window.end);
    const type = IepReportType[window.type];
    const now = new Date();
    return serializable(async (tx) => {
      const student = await tx.student.findUnique({ where: { id: studentId }, select: { id: true, full_name: true } });
      if (!student) return false;
      const reports = await tx.iepReport.findMany({
        where: { student_id: studentId, report_type: IepReportType.WEEKLY, status: IepReportStatus.APPROVED, period_start: { gte: start, lte: end } },
        select: { id: true, period_start: true, period_end: true, versions: { orderBy: { version_number: "desc" }, take: 1, select: { id: true, version_number: true, snapshot: true, generated_by_id: true } } },
      });
      if (reports.length === 0) return false;
      const existing = await tx.iepReport.findFirst({ where: { student_id: studentId, report_type: type, period_start: start }, select: reportCoreSelect });
      if (existing && IN_REVIEW.includes(existing.status)) return false;
      if (existing && !(await staleIds(tx, [existing])).has(existing.id)) return false;
      // The weeks of the plans of the days, those with no approved weekly report being the ones the summary is still missing.
      const plans = await tx.iepPlan.findMany({ where: { student_id: studentId, period_start: { lte: end }, period_end: { gte: start } }, select: { period_start: true, period_end: true, weeks: true }, orderBy: { period_start: "asc" } });
      const weeksOfPlans = plans.flatMap((plan) => planUnits(formatIsoDate(plan.period_start), formatIsoDate(plan.period_end), plan.weeks)).filter((unit) => unit.start >= window.start && unit.start <= window.end);
      const reported = new Set(reports.map((report) => formatIsoDate(report.period_start)));
      const missing = weeksOfPlans.filter((unit) => !reported.has(unit.start)).map((unit) => unit.start);
      const sources = reports.map((report) => ({
        snapshot: report.versions[0]!.snapshot as unknown as IepReportSnapshot,
        report: { id: report.id, version: report.versions[0]!.version_number },
        plan: { period_start: formatIsoDate(report.period_start), period_end: formatIsoDate(report.period_end), weeks: 1 },
      }));
      const built = buildSummarySnapshot({ id: student.id, full_name: student.full_name }, type, { start: window.start, end: window.end }, sources, weeksOfPlans.length, now, missing);
      // What the SE teacher wrote about the period stays when the summary is built again.
      const earlier = existing ? await tx.iepReportVersion.findUnique({ where: { id: existing.versions[0]!.id }, select: { snapshot: true } }) : null;
      const written = earlier?.snapshot as { narrative?: string; recommendations?: string[]; goal_notes?: { goal_id: string; text: string }[] } | null | undefined;
      // A note for a goal stays while the goal is in the report.
      const kept = (written?.goal_notes ?? []).filter((note) => built.goals.some((goal) => goal.goal_id === note.goal_id));
      const snapshot = { ...built, ...(written?.narrative ? { narrative: written.narrative } : {}), ...(written?.recommendations?.length ? { recommendations: written.recommendations } : {}), ...(kept.length > 0 ? { goal_notes: kept } : {}) };
      const hash = summaryHash(await approvedPlanVersionIds(tx, studentId, start, end));
      const version = { snapshot: snapshot as unknown as Prisma.InputJsonValue, coverage_hash: hash, generated_by_id: reports[0]!.versions[0]!.generated_by_id, generated_at: now };
      await store(tx, existing, { student_id: studentId, plan_id: null, report_type: type, period_start: start, period_end: end }, version);
      return true;
    });
  }
}
