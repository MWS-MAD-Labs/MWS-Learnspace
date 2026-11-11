import { IepReviewCommand, IepReviewStage } from "../constants/iep";
import { AttendanceStatus, IepAction, IepReportType } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import { IepEvidenceService } from "../service/iep-evidence-service";
import { IepReportPublicationService } from "../service/iep-report-publication-service";
import { IepReportReviewService } from "../service/iep-report-review-service";
import { IepReportService } from "../service/iep-report-service";
import { IepService } from "../service/iep-service";
import { addDays, mondayOf, parseIsoDate } from "../utils/date";
import type { IepEvidenceEntryRequest } from "../validation/iep-evidence-validation";

type Args = { today: string; studentId: string; teacher: AuthPrincipal; coordinator: AuthPrincipal };

const WEEK = 7;

// Weekly evidence and reports for a student whose IEP is ready, so the pages for them have something to show.
// A holiday week and a sick week, then four submitted weeks, one draft this week, and five reports at different points of the review. Two are approved: one is
// shared with the guardians, one of whom has read it, and the other waits to be shared.
export async function seedIep({ today, studentId, teacher, coordinator }: Args): Promise<{ evidenceWeeks: number; reports: number }> {
  const thisMonday = mondayOf(today);
  const [earliest, oldest, middle, latest] = [-4, -3, -2, -1].map((back) => addDays(thisMonday, back * WEEK)) as [string, string, string, string];
  const design = await IepService.get(studentId, teacher);
  const [steady, quick] = design.goals;
  if (!steady || !quick) return { evidenceWeeks: 0, reports: 0 };

  // The plan was ready six weeks ago, so the weeks before it are not asked for. The week after is a school holiday and the
  // next one is a sick week of the student (no day attended), so neither needs evidence and the month still passes the gate.
  const holidayWeek = addDays(thisMonday, -6 * WEEK);
  const sickWeek = addDays(thisMonday, -5 * WEEK);
  await prismaClient.iepChange.updateMany({ where: { action: IepAction.READINESS_CHANGED, plan: { student_id: studentId } }, data: { created_at: new Date(`${holidayWeek}T01:00:00.000Z`) } });
  await prismaClient.schoolHoliday.create({ data: { name: "Libur Pertengahan Semester", start_date: parseIsoDate(holidayWeek), end_date: parseIsoDate(addDays(holidayWeek, 6)), created_by_id: teacher.user.id } });
  const student = await prismaClient.student.findUnique({ where: { id: studentId }, select: { class_id: true } });
  if (student?.class_id) {
    await prismaClient.attendanceRecord.createMany({
      data: [0, 1, 2, 3, 4].map((day) => ({ student_id: studentId, class_id: student.class_id!, date: parseIsoDate(addDays(sickWeek, day)), status: AttendanceStatus.SICK, notes: "Fever", recorded_by_id: teacher.user.id })),
    });
  }

  const entry = (goal: typeof steady, score: number, outcome: string, achieved = false): IepEvidenceEntryRequest => ({
    goal_id: goal.id,
    expected_goal_lifecycle_version: goal.lifecycle_version,
    score,
    achievement_confirmed: achieved,
    strategy_support: goal.current.strategy_points.join("\n"),
    response_outcome: outcome,
    strengths: "Warm and eager to join in",
    support_needs: "A short reminder at the door",
    home_school_connection: "Practise the same routine at home",
    activity: "Morning circle",
    setting: "Classroom",
    frequency: "Daily",
  });

  const submitWeek = async (week: string, entries: IepEvidenceEntryRequest[]) => {
    await IepEvidenceService.save(studentId, { week_starting: week, expected_version: 0, entries }, teacher);
    await IepEvidenceService.submit(studentId, { week_starting: week, expected_version: 1, entries }, teacher);
  };
  await submitWeek(earliest, [entry(steady, 3, "Greeted one classmate after a reminder"), entry(quick, 2, "Needed help to find the card")]);
  await submitWeek(oldest, [entry(steady, 3, "Greeted one classmate with a prompt"), entry(quick, 3, "Used the card once with help")]);
  await submitWeek(middle, [entry(steady, 4, "Greeted two classmates"), entry(quick, 4, "Used the card twice without help")]);
  // The second goal is met in the last week, so it shows as achieved and the report keeps its history.
  await submitWeek(latest, [entry(steady, 4, "Greeted three classmates"), entry(quick, 5, "Asked for a break with the card every time", true)]);
  await IepEvidenceService.save(studentId, { week_starting: thisMonday, expected_version: 0, entries: [entry(steady, 4, "Greeted classmates on three days so far")] }, teacher);

  const weekly = async (week: string) => IepReportService.generate(studentId, { report_type: IepReportType.WEEKLY, period_start: week, expected_version: 0 }, teacher);
  const send = (report: Awaited<ReturnType<typeof weekly>>) => IepReportService.submit(report.id, { expected_version: report.version, expected_report_version_id: report.current.id }, teacher);
  const decide = (report: Awaited<ReturnType<typeof weekly>>, command: IepReviewCommand, comment?: string) =>
    IepReportReviewService.decide(
      report.id,
      IepReviewStage.COORDINATOR,
      command === IepReviewCommand.APPROVE
        ? { command, expected_version: report.version, expected_report_version_id: report.current.id }
        : { command, expected_version: report.version, expected_report_version_id: report.current.id, comment: comment ?? "" },
      coordinator,
    );

  // The approved week is shared with the student's guardians, and the first of them has read it. Guardians come from the
  // sync, so without one (a sync that has not run) the report is simply left unshared.
  const publish = async (report: Awaited<ReturnType<typeof weekly>>) => {
    const guardian = await prismaClient.guardian.findFirst({ where: { student_id: studentId, is_active: true }, orderBy: [{ is_primary: "desc" }, { full_name: "asc" }] });
    if (!guardian) return;
    await IepReportPublicationService.publish(report.id, { expected_version: report.version, expected_report_version_id: report.current.id }, coordinator);
    const publication = await prismaClient.iepReportPublication.findFirstOrThrow({ where: { report_id: report.id }, select: { id: true } });
    await prismaClient.iepReportAcknowledgment.create({ data: { publication_id: publication.id, guardian_id: guardian.id } });
  };

  // The earliest week is approved and not shared yet, so Publish to Guardians is there to try.
  await decide(await send(await weekly(earliest)), IepReviewCommand.APPROVE);
  // The oldest week was sent back for more detail, the middle one is approved, the last one waits for the coordinator.
  await decide(await send(await weekly(oldest)), IepReviewCommand.REQUEST_REVISION, "Add what the family can do at home");
  const approved = await decide(await send(await weekly(middle)), IepReviewCommand.APPROVE);
  await publish(approved);
  await send(await weekly(latest));
  // The month of the earliest week, whose weeks are all written or before the plan was ready, so it passes the gate.
  // Past the coordinator and now with the director.
  const monthly = await IepReportService.generate(studentId, { report_type: IepReportType.MONTHLY, period_start: `${earliest.slice(0, 7)}-01`, expected_version: 0 }, teacher);
  await decide(await send(monthly), IepReviewCommand.APPROVE);

  return { evidenceWeeks: 5, reports: 5 };
}
