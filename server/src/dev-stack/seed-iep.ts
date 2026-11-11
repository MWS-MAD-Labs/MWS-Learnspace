import { IepReviewCommand, IepReviewStage } from "../constants/iep";
import { IepReadiness } from "../generated/prisma/client";
import type { AuthPrincipal } from "../model/auth-model";
import { IepEvidenceService } from "../service/iep-evidence-service";
import { IepReportReviewService } from "../service/iep-report-review-service";
import { IepReportService } from "../service/iep-report-service";
import { IepService } from "../service/iep-service";
import { addDays, mondayOf } from "../utils/date";
import type { IepEvidenceEntryRequest } from "../validation/iep-evidence-validation";

type Args = { today: string; studentId: string; teacher: AuthPrincipal; coordinator: AuthPrincipal };

const WEEK = 7;

const goal = (text: string) => ({
  goal_points: [text],
  strategy_points: ["Visual cues at the door", "A short routine every day"],
  criteria_points: ["Does it without a reminder on four days out of five", "Keeps it up for two weeks"],
});

// A student with two plans: the last four weeks, finished and reported, and the four weeks that run now, copied from it, whose
// first week is a draft. The report of the finished plan waits for the director.
export async function seedIep({ today, studentId, teacher, coordinator }: Args): Promise<{ evidenceWeeks: number; reports: number }> {
  const thisMonday = mondayOf(today);
  const weeks = [-4, -3, -2, -1].map((back) => addDays(thisMonday, back * WEEK)) as [string, string, string, string];

  // The finished plan: two goals, ready, with a week of evidence for each of its four weeks.
  const created = await IepService.createPlan(studentId, { period_start: weeks[0], weeks: 4, copy_goals: false }, teacher);
  const finished = created.plan!.id;
  await IepService.addGoal(finished, goal("Greets a classmate by name"), teacher);
  await IepService.addGoal(finished, goal("Asks for a break with a card"), teacher);
  let design = await IepService.getPlan(finished, teacher);
  design = await IepService.setReadiness(finished, { expected_version: design.version, readiness: IepReadiness.READY }, coordinator);
  const [steady, quick] = design.goals;
  if (!steady || !quick) return { evidenceWeeks: 0, reports: 0 };

  const entry = (target: typeof steady, score: number, outcome: string, achieved = false): IepEvidenceEntryRequest => ({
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
  const submitWeek = async (planId: string, week: string, entries: IepEvidenceEntryRequest[]) => {
    await IepEvidenceService.save(planId, { week_starting: week, expected_version: 0, entries }, teacher);
    await IepEvidenceService.submit(planId, { week_starting: week, expected_version: 1, entries }, teacher);
  };
  await submitWeek(finished, weeks[0], [entry(steady, 3, "Greeted one classmate after a reminder"), entry(quick, 2, "Needed help to find the card")]);
  await submitWeek(finished, weeks[1], [entry(steady, 3, "Greeted one classmate with a prompt"), entry(quick, 3, "Used the card once with help")]);
  await submitWeek(finished, weeks[2], [entry(steady, 4, "Greeted two classmates"), entry(quick, 4, "Used the card twice without help")]);
  // The second goal is met in the last week, so it shows as achieved and the report keeps its history.
  await submitWeek(finished, weeks[3], [entry(steady, 4, "Greeted three classmates"), entry(quick, 5, "Asked for a break with the card every time", true)]);

  // The report of the finished plan goes to the coordinator, who approves it, and now it waits for the director.
  const report = await IepReportService.generate(finished, { expected_version: 0 }, teacher);
  const sent = await IepReportService.submit(report.id, { expected_version: report.version, expected_report_version_id: report.current.id }, teacher);
  await IepReportReviewService.decide(sent.id, IepReviewStage.COORDINATOR, { command: IepReviewCommand.APPROVE, expected_version: sent.version, expected_report_version_id: sent.current.id }, coordinator);

  // The plan that runs now starts from the active goal of the one before it, and its first week is a draft.
  const running = await IepService.createPlan(studentId, { period_start: thisMonday, weeks: 4, copy_goals: true }, teacher);
  const next = running.plan!.id;
  const copied = await IepService.setReadiness(next, { expected_version: running.version, readiness: IepReadiness.READY }, coordinator);
  const [continued] = copied.goals;
  if (continued) await IepEvidenceService.save(next, { week_starting: thisMonday, expected_version: 0, entries: [entry(continued, 4, "Greeted classmates on three days so far")] }, teacher);

  return { evidenceWeeks: 5, reports: 1 };
}
