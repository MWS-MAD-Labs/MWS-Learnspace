import { IepDeliveryAction } from "../constants/iep";
import { IepReportStatus, IepReportType } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import { IepReportDeliveryService } from "../service/iep-report-delivery-service";
import { IepReportService } from "../service/iep-report-service";
import { parseIsoDate } from "../utils/date";
import { reviewIepByNarrative, writeIepCards } from "./iep-narrative-flow";
import { GOAL_NOTES, MID_NARRATIVE, MID_RECOMMENDATIONS, MONTHS, named, NOTES, OUTCOMES, SEMESTER_NARRATIVE, SEMESTER_RECOMMENDATIONS, STATEMENT, STRATEGY, type Skill } from "./iep-sample";
import { approvedWeek, approvePlanIep, goalsByStatement, nameOf, samplePlanIep, semesterOn, weeksOf, writePlanIep, yearPlanOf, type MonthWords, type SeedSemester, type SeedWeek } from "./iep-seed-flow";

type Args = { today: string; studentId: string; teacher: AuthPrincipal; coordinator: AuthPrincipal; director: AuthPrincipal };

const clamp = (value: number) => Math.max(1, Math.min(5, Math.round(value)));

// The goals the weeks work on, by the month of the semester they begin in: reading the words is reached in the third month, and the second
// stage of reading begins in the fourth. The others go on to the end. A score climbs a little from week to week.
const THREADS: { skill: Skill; stage: number; from: number; to: number; rate: number; offset: number }[] = [
  { skill: "read", stage: 0, from: 0, to: 2, rate: 0.33, offset: 0.4 },
  { skill: "focus", stage: 0, from: 0, to: 5, rate: 0.17, offset: 0 },
  { skill: "write", stage: 0, from: 0, to: 5, rate: 0.15, offset: -0.2 },
  { skill: "read", stage: 1, from: 3, to: 5, rate: 0.22, offset: 0.6 },
];

// What a goal scores in a week of a month; null when the week does not work on it. A goal is reached in the fourth week of its last month.
function scoreOf(thread: (typeof THREADS)[number], month: number, week: number, weeks: number): { score: number; reached: boolean } | null {
  if (month < thread.from || month > thread.to) return null;
  const climbing = clamp(1 + ((month - thread.from) * 5 + week) * thread.rate + thread.offset);
  if (thread.to === 5 || month < thread.to) return { score: climbing, reached: false };
  const end = Math.min(3, weeks - 1);
  if (week > end) return null;
  return week === end ? { score: 5, reached: true } : { score: Math.min(climbing, 4), reached: false };
}

const monthName = (month: string) => new Intl.DateTimeFormat("id-ID", { month: "long", timeZone: "UTC" }).format(parseIsoDate(`${month}-01`));

const reportsOf = (studentId: string, type: IepReportType, semester: SeedSemester) =>
  prismaClient.iepReport.findMany({ where: { student_id: studentId, report_type: type, period_start: { gte: parseIsoDate(semester.start), lte: parseIsoDate(semester.end) } }, orderBy: { period_start: "asc" }, select: { id: true, period_start: true, period_end: true } });

// The note of each goal of a report, by what the goal is about.
async function goalNotesOf(reportId: string, name: string, teacher: AuthPrincipal) {
  const { current } = await IepReportService.get(reportId, teacher);
  return current.snapshot.goals.map((goal) => {
    const skill = (Object.keys(STATEMENT) as Skill[]).find((key) => STATEMENT[key].some((text) => goal.goal_text === named(text, name)));
    if (!skill) throw new Error(`The report holds a goal the sample does not know: ${goal.goal_text}`);
    return { goal_id: goal.goal_id, text: named(GOAL_NOTES[skill], name) };
  });
}

// Reports go to the guardians once approved; a student with no guardian has nobody to send them to.
async function send(reportId: string, studentId: string, teacher: AuthPrincipal) {
  if ((await prismaClient.guardian.count({ where: { student_id: studentId, is_active: true } })) === 0) return;
  const approved = await IepReportService.get(reportId, teacher);
  await IepReportDeliveryService.set(reportId, { expected_version: approved.version, action: IepDeliveryAction.SEND_NOW }, teacher);
}

// A student with the whole semester written as a school would: the Plan IEP approved and signed as the semester began, every week that began by
// today written with a photo and approved, the months that are over approved by the coordinator and the principal and sent to the guardians
// except the last one, which waits to be sent, the mid semester report sent, and the semester report written.
export async function seedIepFull({ today, studentId, teacher, coordinator, director }: Args): Promise<{ weeks: number; months: number; program: string; reports: Record<string, string> }> {
  const semester = await semesterOn(today);
  const plan = await yearPlanOf(studentId, semester, today);
  const name = await nameOf(studentId);
  const weeks = await weeksOf(semester, plan, today);
  if (weeks.length === 0) throw new Error("The semester has no school week yet.");
  const program = await writePlanIep({ studentId, semester, content: await samplePlanIep(name, undefined, studentId), teacher });
  await approvePlanIep({ program, openedOn: weeks[0]!.start, parent: `Ibu ${name}`, teacher, coordinator });
  const goalIds = await goalsByStatement(plan.id, program.id, teacher);

  const months = [...new Set(weeks.map((week) => week.month))];
  const wordsOf = (month: string): MonthWords => {
    const words = named(MONTHS[months.indexOf(month) % MONTHS.length]!, name);
    return { ...words, narrative: words.narrative.replaceAll("{month}", monthName(month)) };
  };
  for (const [index, week] of weeks.entries()) {
    const inMonth: SeedWeek[] = weeks.filter((other) => other.month === week.month);
    const work = THREADS.flatMap((thread) => {
      const result = scoreOf(thread, months.indexOf(week.month), inMonth.indexOf(week), inMonth.length);
      if (!result) return [];
      const goalId = goalIds.get(named(STATEMENT[thread.skill][thread.stage]!, name))!;
      return [{ goalId, ...result, strategy: STRATEGY[thread.skill][thread.stage]!, outcome: named(OUTCOMES[thread.skill][result.score - 1]!, name) }];
    });
    await approvedWeek({ planId: plan.id, week, work, words: named(NOTES[index % NOTES.length]!, name), month: wordsOf(week.month), photo: index, teacher, coordinator });
  }

  // The reports are reviewed once every week is approved: the coordinator, then the principal.
  const reviewers = [[coordinator], [director]];
  const reports: Record<string, string> = {};
  const monthly = await reportsOf(studentId, IepReportType.MONTHLY, semester);
  for (const [index, report] of monthly.entries()) {
    const month = months[index]!;
    reports[month] = report.id;
    const words = wordsOf(month);
    const values = { NARRATIVE: words.narrative, RECOMMENDATIONS: words.recommendations, GOAL_NOTES: await goalNotesOf(report.id, name, teacher) };
    if (index === monthly.length - 1) await writeIepCards(report.id, teacher, values);
    else {
      await reviewIepByNarrative({ reportId: report.id, writer: teacher, reviewers, values });
      await send(report.id, studentId, teacher);
    }
  }
  const [mid] = await reportsOf(studentId, IepReportType.MID_SEMESTER, semester);
  if (mid) {
    reports.MID_SEMESTER = mid.id;
    const values = { NARRATIVE: named(MID_NARRATIVE, name), RECOMMENDATIONS: named(MID_RECOMMENDATIONS, name), GOAL_NOTES: await goalNotesOf(mid.id, name, teacher) };
    // It sums up its months, so it is sent only when its half is over and its months are approved.
    const waiting = await prismaClient.iepReport.count({ where: { student_id: studentId, report_type: IepReportType.MONTHLY, period_start: { gte: mid.period_start, lte: mid.period_end }, status: { not: IepReportStatus.APPROVED } } });
    if (waiting > 0 || mid.period_end >= parseIsoDate(today)) await writeIepCards(mid.id, teacher, values);
    else {
      await reviewIepByNarrative({ reportId: mid.id, writer: teacher, reviewers, values });
      await send(mid.id, studentId, teacher);
    }
  }
  const [whole] = await reportsOf(studentId, IepReportType.SEMESTER, semester);
  if (whole) {
    reports.SEMESTER = whole.id;
    await writeIepCards(whole.id, teacher, { NARRATIVE: named(SEMESTER_NARRATIVE, name), RECOMMENDATIONS: named(SEMESTER_RECOMMENDATIONS, name), GOAL_NOTES: await goalNotesOf(whole.id, name, teacher) });
  }
  return { weeks: weeks.length, months: months.length, program: program.id, reports };
}

// Takes away everything of the IEP of a student, in the order the records hold on to each other, so the semester can be written again. For the UAT only.
export async function resetIepOfStudent(studentId: string): Promise<void> {
  const own = { student_id: studentId };
  await prismaClient.iepReportPublication.deleteMany({ where: { report: own } });
  await prismaClient.iepReport.deleteMany({ where: own });
  await prismaClient.iepAttachment.deleteMany({ where: own });
  await prismaClient.iepEvidenceEntry.deleteMany({ where: { evidence: own } });
  await prismaClient.iepWeeklyEvidence.deleteMany({ where: own });
  await prismaClient.iepChange.deleteMany({ where: own });
  await prismaClient.iepChange.deleteMany({ where: { plan: own } });
  await prismaClient.iepPlanNote.deleteMany({ where: { plan: own } });
  await prismaClient.iepGoal.deleteMany({ where: { plan: own } });
  await prismaClient.iepPlan.deleteMany({ where: own });
  await prismaClient.iepProgram.deleteMany({ where: own });
}
