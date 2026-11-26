import { IepReviewCommand, IepReviewStage } from "../constants/iep";
import { IepReadiness, IepReportStatus } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import { IepEvidenceService } from "../service/iep-evidence-service";
import { IepReportReviewService } from "../service/iep-report-review-service";
import { planUnits } from "../utils/iep-plan-period";
import { IepPlanAutomationService } from "../service/iep-plan-automation-service";
import { IepReportService } from "../service/iep-report-service";
import { IepService } from "../service/iep-service";
import { IepWeekService } from "../service/iep-week-service";
import { parseIsoDate } from "../utils/date";
import type { IepEvidenceEntryRequest } from "../validation/iep-evidence-validation";

type Args = { today: string; studentId: string; teacher: AuthPrincipal; coordinator: AuthPrincipal };

const goal = (text: string) => ({
  goal_points: [text],
  strategy_points: ["Visual cues at the door", "A short routine every day"],
  short_goal_id: null,
});

// A student with the plan of this month, ready, with the evidence and the weekly report approved by the coordinator of each week of the
// month that is over (the monthly and semester reports are made from them), and a draft of evidence for the week that runs now.
export async function seedIep({ today, studentId, teacher, coordinator }: Args): Promise<{ evidenceWeeks: number; reports: number }> {
  const around = await IepWeekService.around(prismaClient, today, 0);
  const thisMonday = around.current.start;
  const month = (await IepPlanAutomationService.schoolPeriods(today)).find((period) => period.start <= today && today <= period.end) ?? { start: around.current.start, end: around.current.end, weeks: 1 };
  const weeks = planUnits(month.start, month.end, month.weeks ?? 1).map((unit) => unit.start).filter((start) => start < thisMonday).slice(0, 4);

  // One plan for the month, with two goals, ready: every week of the month is written against it.
  await IepPlanAutomationService.prepare(studentId, [month]);
  const planId = (await prismaClient.iepPlan.findFirstOrThrow({ where: { student_id: studentId, period_start: parseIsoDate(month.start) }, select: { id: true } })).id;
  await IepService.addGoal(planId, goal("Greets a classmate by name"), teacher);
  await IepService.addGoal(planId, goal("Asks for a break with a card"), teacher);

  const entry = (target: { id: string; lifecycle_version: number; current: { strategy_points: string[] } }, score: number, outcome: string, achieved = false): IepEvidenceEntryRequest => ({
    goal_id: target.id,
    expected_goal_lifecycle_version: target.lifecycle_version,
    score,
    achievement_confirmed: achieved,
    strategy_support: target.current.strategy_points.join("\n"),
    response_outcome: outcome,
  });
  const weekNotes = { strengths: "Warm and eager to join in", challenges: "A short reminder at the door", special_note: null, home_school_points: ["Practise the same routine at home"] };
  const readyPlan = async (planId: string) => {
    const design = await IepService.getPlan(planId, teacher);
    return IepService.setReadiness(planId, { expected_version: design.version, readiness: IepReadiness.READY }, coordinator);
  };
  const submitWeek = async (planId: string, week: string, entries: IepEvidenceEntryRequest[]) => {
    await IepEvidenceService.save(planId, { week_starting: week, expected_version: 0, entries, ...weekNotes }, teacher);
    await IepEvidenceService.submit(planId, { week_starting: week, expected_version: 1, entries, ...weekNotes }, teacher);
  };
  // The weekly report was built when the week was submitted; it is sent and approved by the coordinator, which ends its review.
  const approve = async (week: string) => {
    const report = await IepReportService.get((await prismaClient.iepReport.findFirstOrThrow({ where: { plan_id: planId, period_start: parseIsoDate(week) }, select: { id: true } })).id, teacher);
    // Submitting the week already sent it to the coordinator; one that was not is sent now.
    const sent = report.status === IepReportStatus.COORDINATOR_REVIEW ? report : await IepReportService.submit(report.id, { expected_version: report.version, expected_report_version_id: report.current.id }, teacher);
    await IepReportReviewService.decide(sent.id, IepReviewStage.COORDINATOR, { command: IepReviewCommand.APPROVE, expected_version: sent.version, expected_report_version_id: sent.current.id }, coordinator);
  };

  const outcomes: [string, string][] = [
    ["Greeted one classmate after a reminder", "Needed help to find the card"],
    ["Greeted one classmate with a prompt", "Used the card once with help"],
    ["Greeted two classmates", "Asked for a break with the card every time"],
    ["Greeted three classmates", ""],
  ];
  const ready = await readyPlan(planId);
  for (const [index, week] of weeks.entries()) {
    const [steady, quick] = ready.goals;
    if (!steady) return { evidenceWeeks: index, reports: index };
    const [steadyWords, quickWords] = outcomes[index]!;
    // The second goal is met in the third week, so the weeks after it carry only the first goal.
    const entries = [entry(steady, 3 + Math.min(index, 1), steadyWords), ...(quick && index <= 2 ? [entry(quick, index === 2 ? 5 : 2 + index, quickWords, index === 2)] : [])];
    await submitWeek(planId, week, entries);
    await approve(week);
  }

  // The week that runs now has a draft of evidence with the goal that is still active.
  const [continued] = (await IepService.getPlan(planId, teacher)).goals.filter((item) => item.status === "ACTIVE");
  if (continued) await IepEvidenceService.save(planId, { week_starting: thisMonday, expected_version: 0, entries: [entry(continued, 4, "Greeted classmates on three days so far")], ...weekNotes }, teacher);

  return { evidenceWeeks: weeks.length + 1, reports: weeks.length };
}
