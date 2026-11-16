import { IepReviewCommand, IepReviewStage } from "../constants/iep";
import { IepReadiness } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import { IepEvidenceService } from "../service/iep-evidence-service";
import { IepReportReviewService } from "../service/iep-report-review-service";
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
  criteria_points: ["Does it without a reminder on four days out of five", "Keeps it up for two weeks"],
});

// A student with a plan for each of the last four weeks of the master data, each with its evidence and its weekly report approved by the coordinator
// (the monthly and semester reports are made from them), and the plan of this week, a draft of evidence with the goal still active.
export async function seedIep({ today, studentId, teacher, coordinator }: Args): Promise<{ evidenceWeeks: number; reports: number }> {
  const around = await IepWeekService.around(prismaClient, today, 4);
  const periods = [...around.past, around.current].map((week) => ({ start: week.start, end: week.end }));
  const weeks = around.past.map((week) => week.start) as [string, string, string, string];
  const thisMonday = around.current.start;

  // The first week: two goals, ready. Each week after it is made by the one before it, with the goals that are still active.
  await IepPlanAutomationService.prepare(studentId, periods);
  const first = (await prismaClient.iepPlan.findFirstOrThrow({ where: { student_id: studentId, period_start: parseIsoDate(weeks[0]) }, select: { id: true } })).id;
  await IepService.addGoal(first, goal("Greets a classmate by name"), teacher);
  await IepService.addGoal(first, goal("Asks for a break with a card"), teacher);

  const entry = (target: { id: string; lifecycle_version: number; current: { strategy_points: string[] } }, score: number, outcome: string, achieved = false): IepEvidenceEntryRequest => ({
    goal_id: target.id,
    expected_goal_lifecycle_version: target.lifecycle_version,
    score,
    achievement_confirmed: achieved,
    strategy_support: target.current.strategy_points.join("\n"),
    response_outcome: outcome,
    strengths: "Warm and eager to join in",
    support_needs: "A short reminder at the door",
    home_school_connection: "Practise the same routine at home",
    activity: "Morning circle",
    setting: "Classroom",
    frequency: "Daily",
  });
  const readyPlan = async (planId: string) => {
    const design = await IepService.getPlan(planId, teacher);
    return IepService.setReadiness(planId, { expected_version: design.version, readiness: IepReadiness.READY }, coordinator);
  };
  const planOf = async (start: string) => (await prismaClient.iepPlan.findFirstOrThrow({ where: { student_id: studentId, period_start: parseIsoDate(start) }, select: { id: true } })).id;
  const submitWeek = async (planId: string, week: string, entries: IepEvidenceEntryRequest[]) => {
    await IepEvidenceService.save(planId, { week_starting: week, expected_version: 0, entries }, teacher);
    await IepEvidenceService.submit(planId, { week_starting: week, expected_version: 1, entries }, teacher);
  };
  // The weekly report was built when the week was submitted; it is sent and approved by the coordinator, which ends its review.
  const approve = async (planId: string) => {
    const report = await IepReportService.get((await prismaClient.iepReport.findUniqueOrThrow({ where: { plan_id: planId }, select: { id: true } })).id, teacher);
    const sent = await IepReportService.submit(report.id, { expected_version: report.version, expected_report_version_id: report.current.id }, teacher);
    await IepReportReviewService.decide(sent.id, IepReviewStage.COORDINATOR, { command: IepReviewCommand.APPROVE, expected_version: sent.version, expected_report_version_id: sent.current.id }, coordinator);
  };

  const outcomes: [string, string][] = [
    ["Greeted one classmate after a reminder", "Needed help to find the card"],
    ["Greeted one classmate with a prompt", "Used the card once with help"],
    ["Greeted two classmates", "Asked for a break with the card every time"],
    ["Greeted three classmates", ""],
  ];
  for (const [index, week] of weeks.entries()) {
    const planId = index === 0 ? first : await planOf(week);
    const design = await readyPlan(planId);
    const [steady, quick] = design.goals;
    if (!steady) return { evidenceWeeks: index, reports: index };
    const [steadyWords, quickWords] = outcomes[index]!;
    // The second goal is met in the third week, so the fourth week carries only the first goal over.
    const entries = [entry(steady, 3 + Math.min(index, 1), steadyWords), ...(quick ? [entry(quick, index === 2 ? 5 : 2 + index, quickWords, index === 2)] : [])];
    await submitWeek(planId, week, entries);
    await approve(planId);
  }

  // The plan of this week was made by the last submitted week, with the goal still active, and has a draft of evidence.
  const running = await readyPlan(await planOf(thisMonday));
  const [continued] = running.goals;
  if (continued && running.plan) await IepEvidenceService.save(running.plan.id, { week_starting: thisMonday, expected_version: 0, entries: [entry(continued, 4, "Greeted classmates on three days so far")] }, teacher);

  return { evidenceWeeks: 5, reports: 4 };
}
