import { SCHOOL_TIME_ZONE } from "../constants/attendance";
import { IepErrorMessage, isDeliveredBySchedule } from "../constants/iep";
import { ResponseError } from "../error/response-error";
import { IepDeliveryState, IepEvidenceStatus, IepNoticeState, IepReportStatus, IepReportType, TeacherRole, type Prisma } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import {
  coverageEntryInclude,
  coverageHash,
  type CoverageEntry,
  reportInclude,
  toPerson,
  type IepDeliveryResponse,
  type IepReportItem,
  type IepReportResponse,
  type IepReportSnapshot,
  type IepStudentWords,
  summaryHash,
  type ReportRow,
} from "../model/iep-report-model";
import { Permission } from "../permissions";
import { formatIsoDate, todayIn } from "../utils/date";
import { IepAccessService } from "./iep-access-service";
import { IepCoverageService } from "./iep-coverage-service";

type Db = Prisma.TransactionClient | typeof prismaClient;

const has = (principal: AuthPrincipal, permission: Permission) => principal.user.permissions.includes(permission);

// Where a report is in review, so nobody changes it under the reviewer.
export const IN_REVIEW: IepReportStatus[] = [IepReportStatus.COORDINATOR_REVIEW, IepReportStatus.DIRECTOR_REVIEW];

type Period = { student_id: string; period_start: Date; period_end: Date };

// The submitted evidence of a student in a period.
const submittedIn = (studentIds: string[], from: Date, to: Date): Prisma.IepEvidenceEntryWhereInput => ({
  evidence: { student_id: { in: studentIds }, status: IepEvidenceStatus.SUBMITTED, week_starting: { gte: from, lte: to } },
});

// One query at a time, so it is safe inside a transaction.
export async function loadCoverage(db: Db, studentId: string, period: { start: Date; end: Date }): Promise<CoverageEntry[]> {
  const entries = await db.iepEvidenceEntry.findMany({ where: submittedIn([studentId], period.start, period.end), include: coverageEntryInclude });
  const versions = await db.iepGoalVersion.findMany({ where: { id: { in: [...new Set(entries.map((entry) => entry.goal_version_id))] } }, select: { id: true, goal_text: true, strategy_support: true, short_goal_id: true } });
  const goals = await db.iepGoal.findMany({ where: { id: { in: [...new Set(entries.map((entry) => entry.goal_id))] } }, select: { id: true, status: true, origin_goal_id: true } });
  const photos = await db.iepAttachment.findMany({ where: { evidence_id: { in: [...new Set(entries.map((entry) => entry.evidence.id))] } }, orderBy: { created_at: "asc" }, select: { id: true, evidence_id: true, original_name: true } });
  const versionById = new Map(versions.map((version) => [version.id, version]));
  const goalById = new Map(goals.map((goal) => [goal.id, goal]));
  return entries.map((entry) => ({ ...entry, goal_version: versionById.get(entry.goal_version_id)!, goal: goalById.get(entry.goal_id)!, photos: photos.filter((photo) => photo.evidence_id === entry.evidence.id).map((photo) => ({ id: photo.id, name: photo.original_name })) }));
}

// The latest version of each approved weekly report whose week starts in the days of a summary.
export async function approvedPlanVersionIds(db: Db, studentId: string, from: Date, to: Date): Promise<string[]> {
  const reports = await db.iepReport.findMany({
    where: { student_id: studentId, report_type: IepReportType.WEEKLY, status: IepReportStatus.APPROVED, period_start: { gte: from, lte: to } },
    select: { versions: { orderBy: { version_number: "desc" }, take: 1, select: { id: true } } },
  });
  return reports.flatMap((report) => report.versions.map((version) => version.id));
}

// Whether the evidence of each report's period still is what the report was built from. One query for them all.
// A summary is stale when the weekly reports it sums up are not the approved ones of its days any more.
export async function staleIds(db: Db, all: readonly (Period & { id: string; plan_id: string | null; versions: { coverage_hash: string }[] })[]): Promise<Set<string>> {
  const summaries = all.filter((report) => report.plan_id === null);
  const stale = new Set<string>();
  for (const report of summaries) {
    const ids = await approvedPlanVersionIds(db, report.student_id, report.period_start, report.period_end);
    if (summaryHash(ids) !== report.versions[0]!.coverage_hash) stale.add(report.id);
  }
  const reports = all.filter((report) => report.plan_id !== null);
  if (reports.length === 0) return stale;
  const from = new Date(Math.min(...reports.map((report) => report.period_start.getTime())));
  const to = new Date(Math.max(...reports.map((report) => report.period_end.getTime())));
  const entries = await db.iepEvidenceEntry.findMany({
    where: submittedIn([...new Set(reports.map((report) => report.student_id))], from, to),
    select: { id: true, updated_at: true, evidence: { select: { student_id: true, week_starting: true } } },
  });
  return new Set([
    ...stale,
    ...reports
      .filter((report) => {
        const inPeriod = entries.filter(
          (entry) => entry.evidence.student_id === report.student_id && entry.evidence.week_starting >= report.period_start && entry.evidence.week_starting <= report.period_end,
        );
        return coverageHash(inPeriod) !== report.versions[0]!.coverage_hash;
      })
      .map((report) => report.id),
  ]);
}

// Whether the report has all it waits for: the weeks of its plan are written, or the weekly reports of its days are approved.
const readyToSend = async (report: ReportRow) => {
  try {
    await IepCoverageService.assertReportReady(report);
    return true;
  } catch (error) {
    if (error instanceof ResponseError) return false;
    throw error;
  }
};

const periodEnded = (periodEnd: Date) => formatIsoDate(periodEnd) < todayIn(SCHOOL_TIME_ZONE);

export const toItem = (report: ReportRow, stale: Set<string>): IepReportItem => ({
  id: report.id,
  student: { id: report.student.id, full_name: report.student.full_name },
  plan_id: report.plan_id,
  report_type: report.report_type,
  period_start: formatIsoDate(report.period_start),
  period_end: formatIsoDate(report.period_end),
  status: report.status,
  version: report.version,
  is_stale: stale.has(report.id),
  period_ended: periodEnded(report.period_end),
  in_progress: !periodEnded(report.period_end),
  version_number: report.versions[0]!.version_number,
  generated_at: report.versions[0]!.generated_at.toISOString(),
  updated_at: report.updated_at.toISOString(),
  published_at: report.publications[0]?.published_at.toISOString() ?? null,
});

// What a transaction needs of a report: its own columns and the latest version, nothing nested. A transaction has one
// connection, so a read with several relations at once (reportInclude) would run its queries in parallel on it.
export const reportCoreSelect = {
  id: true,
  student_id: true,
  plan_id: true,
  plan: { select: { weeks: true, period_end: true } },
  report_type: true,
  period_start: true,
  period_end: true,
  status: true,
  version: true,
  versions: { orderBy: { version_number: "desc" }, take: 1, select: { id: true, version_number: true, coverage_hash: true } },
} as const satisfies Prisma.IepReportSelect;

export type ReportCore = Prisma.IepReportGetPayload<{ select: typeof reportCoreSelect }>;

// For inside a transaction. The whole report, for a response, is read after it with loadReport.
export async function reportCore(db: Db, reportId: string): Promise<ReportCore> {
  const report = await db.iepReport.findUnique({ where: { id: reportId }, select: reportCoreSelect });
  if (!report) throw new ResponseError(404, IepErrorMessage.REPORT_NOT_FOUND);
  return report;
}

// Outside a transaction only: it reads several relations at once.
export async function loadReport(db: typeof prismaClient, reportId: string): Promise<ReportRow> {
  const report = await db.iepReport.findUnique({ where: { id: reportId }, include: reportInclude });
  if (!report) throw new ResponseError(404, IepErrorMessage.REPORT_NOT_FOUND);
  return report;
}

// 404 when the report does not exist, 403 when its student is out of reach.
export async function loadReadableReport(reportId: string, principal: AuthPrincipal): Promise<ReportRow> {
  const report = await loadReport(prismaClient, reportId);
  await IepAccessService.assertCanRead(report.student_id, principal);
  return report;
}

type Published = ReportRow["publications"][number] | null;

// How a weekly report goes to the guardians. A report that was published by hand before there was a schedule counts as sent.
function deliveryOf(report: ReportRow, published: Published, guardianCount: number, maySend: boolean): IepDeliveryResponse | null {
  if (!isDeliveredBySchedule(report.report_type) || report.status !== IepReportStatus.APPROVED) return null;
  const latest = report.versions[0]!;
  const sentNow = published?.report_version.version_number === latest.version_number;
  return {
    state: report.delivery_state ?? (sentNow ? IepDeliveryState.SENT : null),
    send_on: report.send_on ? formatIsoDate(report.send_on) : null,
    sent_at: published ? published.published_at.toISOString() : null,
    guardian_count: guardianCount,
    acknowledged_count: published?._count.acknowledgments ?? 0,
    note: report.delivery_note,
    can_send: maySend && !sentNow,
  };
}

// The class and the SE teachers of a student as the report names them. One query at a time.
export async function reportSheetMeta(db: Db, studentId: string): Promise<{ class_label: string | null; grade_id: string | null; se_teachers: string[] }> {
  const classRow = await db.student.findUnique({ where: { id: studentId }, select: { class: { select: { name: true, grade: { select: { id: true, name: true } } } } } });
  const supports = await db.studentSupport.findMany({ where: { student_id: studentId }, orderBy: { member_name: "asc" }, select: { member_name: true } });
  return {
    class_label: classRow?.class ? (classRow.class.name.startsWith(classRow.class.grade.name) ? classRow.class.name : `${classRow.class.grade.name} ${classRow.class.name}`) : null,
    grade_id: classRow?.class?.grade.id ?? null,
    se_teachers: supports.map((support) => support.member_name),
  };
}

// The people around the student that a text may name: the nickname, the teachers of the class, the heads the IEP names, and the active guardians.
// One query at a time.
export async function reportPeople(db: Db, studentId: string): Promise<IepStudentWords> {
  const student = await db.student.findUnique({ where: { id: studentId }, select: { nick_name: true, class_id: true, iep_principal_name: true, iep_se_head_name: true } });
  const teaching = student?.class_id ? await db.teachingAssignment.findMany({ where: { class_id: student.class_id }, orderBy: { member_name: "asc" }, select: { role: true, member_name: true, subject: { select: { name: true } } } }) : [];
  const guardians = await db.guardian.findMany({ where: { student_id: studentId, is_active: true }, orderBy: [{ is_primary: "desc" }, { full_name: "asc" }], select: { full_name: true, relationship: true } });
  const named = (role: TeacherRole) => teaching.filter((row) => row.role === role).map((row) => row.member_name);
  return {
    nick_name: student?.nick_name ?? "",
    homeroom_teachers: named(TeacherRole.HOMEROOM),
    supporting_homeroom_teachers: named(TeacherRole.SUPPORTING_HOMEROOM),
    subject_teachers: teaching.filter((row) => row.role === TeacherRole.SUBJECT_TEACHER && row.subject).map((row) => ({ subject: row.subject!.name, name: row.member_name })),
    principal: student?.iep_principal_name ?? null,
    se_head: student?.iep_se_head_name ?? null,
    guardians: guardians.map((guardian) => ({ name: guardian.full_name, relationship: guardian.relationship })),
  };
}

export async function toResponse(report: ReportRow, principal: AuthPrincipal): Promise<IepReportResponse> {
  const stale = (await staleIds(prismaClient, [report])).has(report.id);
  const canWrite = await IepAccessService.canWrite(report.student_id, principal);
  const guardianCount = await prismaClient.guardian.count({ where: { student_id: report.student_id, is_active: true } });
  const published = report.publications[0] ?? null;
  const latest = report.versions[0]!;
  const meta = await reportSheetMeta(prismaClient, report.student_id);
  const people = await reportPeople(prismaClient, report.student_id);
  const waiting = published ? await prismaClient.iepReportNotice.count({ where: { publication_id: published.id, state: { not: IepNoticeState.SENT } } }) : 0;
  const ended = periodEnded(report.period_end);
  // Sent as soon as the weeks it stands on are written, not at the end of its days.
  const ready = await readyToSend(report);
  return {
    id: report.id,
    student: report.student,
    class_label: meta.class_label,
    se_teachers: meta.se_teachers,
    student_words: people,
    plan_id: report.plan_id,
    report_type: report.report_type,
    period_start: formatIsoDate(report.period_start),
    period_end: formatIsoDate(report.period_end),
    status: report.status,
    version: report.version,
    is_stale: stale,
    current: {
      id: latest.id,
      version_number: latest.version_number,
      generated_at: latest.generated_at.toISOString(),
      generated_by: toPerson(latest.generated_by),
      snapshot: latest.snapshot as unknown as IepReportSnapshot,
    },
    reviews: report.reviews.map((review) => ({
      id: review.id,
      report_version: review.report_version.version_number,
      decision: review.decision,
      comment: review.comment,
      actor: toPerson(review.actor),
      created_at: review.created_at.toISOString(),
      items: review.items.map((item) => ({ id: item.id, target: item.target, ref: item.ref, comment: item.comment, resolved: item.resolved_at !== null })),
    })),
    period_ended: ended,
    can_submit: canWrite && !stale && ready && (report.status === IepReportStatus.GENERATED || report.status === IepReportStatus.REVISION_REQUESTED),
    can_review:
      (report.status === IepReportStatus.COORDINATOR_REVIEW && has(principal, Permission.IEP_MANAGE)) ||
      (report.status === IepReportStatus.DIRECTOR_REVIEW && has(principal, Permission.IEP_APPROVE)),
    publication: published
      ? {
          id: published.id,
          number: published.number,
          report_version: published.report_version.version_number,
          published_at: published.published_at.toISOString(),
          published_by: toPerson(published.published_by),
          guardian_count: guardianCount,
          acknowledged_count: published._count.acknowledgments,
        }
      : null,
    delivery: deliveryOf(report, published, guardianCount, canWrite),
    // An approved report whose evidence did not change, not yet published in this version, with a guardian to show it to.
    can_resend: canWrite && waiting > 0,
    can_edit_narrative:
      canWrite && report.plan_id === null && report.report_type !== IepReportType.WEEKLY && (report.status === IepReportStatus.GENERATED || report.status === IepReportStatus.REVISION_REQUESTED),
    can_publish:
      canWrite &&
      report.status === IepReportStatus.APPROVED &&
      !stale &&
      guardianCount > 0 &&
      published?.report_version.version_number !== latest.version_number,
  };
}
