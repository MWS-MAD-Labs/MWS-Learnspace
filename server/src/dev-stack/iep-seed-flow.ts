import sharp from "sharp";
import type { z } from "zod";
import { IepConsentDecision, IepProgramCommand, IepProgramSection } from "../constants/iep-program";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import type { IepProgramResponse } from "../model/iep-program-model";
import { IepAttachmentService } from "../service/iep-attachment-service";
import { IepCoverageService } from "../service/iep-coverage-service";
import { IepEvidenceService } from "../service/iep-evidence-service";
import { IepPlanAutomationService } from "../service/iep-plan-automation-service";
import { planWeeksOf } from "../service/iep-plan-weeks";
import { IepProgramService } from "../service/iep-program-service";
import { ClassSubjectService } from "../service/class-subject-service";
import { IepWeekGoalService } from "../service/iep-week-goal-service";
import { IepWeekReviewService } from "../service/iep-week-review-service";
import { IepWeekService } from "../service/iep-week-service";
import { formatIsoDate, parseIsoDate } from "../utils/date";
import { IEP_PROGRAM_SECTION_SCHEMAS } from "../validation/iep-program-validation";
import { LONG_GOALS, named, PROGRAM } from "./iep-sample";

// The steps the IEP seeds share, taken through the services in the order a school does: the Plan IEP of the semester is written and approved,
// then each week picks its goals from it, holds its evidence and a photo, is sent, and is approved.

export type SeedSemester = { id: string; start: string; end: string };
// A school week of a semester, and whether it is the last of its month: the one that also asks for the notes of the month.
export type SeedWeek = { start: string; end: string; month: string; last: boolean };
type PlanSection = Exclude<IepProgramSection, IepProgramSection.TEAM | IepProgramSection.CONSENT>;
export type PlanIepContent = { [K in PlanSection]: z.input<(typeof IEP_PROGRAM_SECTION_SCHEMAS)[K]> };

const SECTIONS = [IepProgramSection.IDENTITY, IepProgramSection.PERFORMANCE, IepProgramSection.SERVICES, IepProgramSection.GOALS, IepProgramSection.SCHEDULE, IepProgramSection.MEASURES, IepProgramSection.HOME] as const satisfies readonly PlanSection[];

const seen = (row: { id: string; start_date: Date; end_date: Date }): SeedSemester => ({ id: row.id, start: formatIsoDate(row.start_date), end: formatIsoDate(row.end_date) });

// The semester of a day; between two semesters, the one that ended last.
export async function semesterOn(day: string): Promise<SeedSemester> {
  const row = await prismaClient.semester.findFirst({ where: { start_date: { lte: parseIsoDate(day) } }, orderBy: { start_date: "desc" }, select: { id: true, start_date: true, end_date: true } });
  if (!row) throw new Error(`No semester has begun by ${day}. Run the sync first: bun run uat:sync`);
  return seen(row);
}

// The plan of the school year of the student, made the way the job makes it.
export async function yearPlanOf(studentId: string, semester: SeedSemester, today: string): Promise<{ id: string; period_start: Date; period_end: Date; weeks: number }> {
  await IepWeekService.ensure(prismaClient, today);
  await IepPlanAutomationService.prepare(studentId, await IepPlanAutomationService.schoolPeriods(today));
  const { academic_year_id } = await prismaClient.semester.findUniqueOrThrow({ where: { id: semester.id }, select: { academic_year_id: true } });
  const plan = await prismaClient.iepPlan.findFirst({ where: { student_id: studentId, academic_year_id }, select: { id: true, period_start: true, period_end: true, weeks: true } });
  if (!plan) throw new Error("The student still has plans of a week or a month from before the plan of the year. Take them away first: bun run uat:seed, or uat:iep-full --reset for that student.");
  return plan;
}

// The weeks of a semester that began by today and hold a school day, first to last.
export async function weeksOf(semester: SeedSemester, plan: { period_start: Date; period_end: Date; weeks: number }, today: string): Promise<SeedWeek[]> {
  const { weeks: calendar } = await IepWeekService.calendar(prismaClient);
  const monthOf = new Map(calendar.map((week) => [week.start, week.month]));
  const units = (await planWeeksOf(prismaClient, plan)).filter((unit) => unit.start >= semester.start && unit.start <= semester.end && unit.start <= today);
  const closed = new Set(await IepCoverageService.noSchoolWeeks(units));
  return units.filter((unit) => !closed.has(unit.start)).map((unit) => ({ start: unit.start, end: unit.end, last: unit.last, month: monthOf.get(unit.start) ?? unit.start.slice(0, 7) }));
}

export async function nameOf(studentId: string): Promise<string> {
  const student = await prismaClient.student.findUniqueOrThrow({ where: { id: studentId }, select: { nick_name: true, full_name: true } });
  return student.nick_name.trim() || student.full_name.split(" ")[0]!;
}

// The whole sample Plan IEP in the words of the student. The subjects are those of Central, so one it does not hold is left out.
export async function samplePlanIep(name: string, goals: PlanIepContent[IepProgramSection.GOALS]["goals"] = LONG_GOALS, studentId?: string): Promise<PlanIepContent> {
  const student = studentId ? await prismaClient.student.findUniqueOrThrow({ where: { id: studentId }, select: { class_id: true } }) : null;
  const classSubjects = student?.class_id === null || student?.class_id === undefined ? [] : await ClassSubjectService.compose(student.class_id);
  const ids = new Map(classSubjects.map((row) => [row.subject.name, row.subject.id]));
  return named(
    {
      [IepProgramSection.IDENTITY]: PROGRAM.identity,
      [IepProgramSection.PERFORMANCE]: PROGRAM.performance,
      [IepProgramSection.SERVICES]: { ...PROGRAM.services, subjects: PROGRAM.services.subjects.flatMap((item) => (ids.has(item.subject) ? [{ ...item, subject_id: ids.get(item.subject)! }] : [])) },
      [IepProgramSection.GOALS]: { goals, learning: PROGRAM.learning },
      [IepProgramSection.SCHEDULE]: { services: PROGRAM.schedule },
      [IepProgramSection.MEASURES]: PROGRAM.measures,
      [IepProgramSection.HOME]: { items: PROGRAM.home },
    },
    name,
  );
}

// Writes the sections of a Plan IEP and marks each as done; the last one sends it to the coordinator. `leave` holds the sections still to be written.
export async function writePlanIep({ studentId, semester, content, teacher, leave = [] }: { studentId: string; semester: SeedSemester; content: PlanIepContent; teacher: AuthPrincipal; leave?: PlanSection[] }): Promise<IepProgramResponse> {
  // One that was started already, by hand, is written over.
  const started = await prismaClient.iepProgram.findFirst({ where: { student_id: studentId, semester_id: semester.id }, select: { id: true, status: true } });
  if (started && started.status !== "DRAFT") throw new Error("The student already has a Plan IEP for this semester that is no draft; choose another student.");
  let program = started ? await IepProgramService.get(started.id, teacher) : await IepProgramService.create(studentId, { semester_id: semester.id }, teacher);
  for (const section of SECTIONS) {
    if (leave.includes(section)) continue;
    if (program.done_sections.includes(section)) program = await IepProgramService.command(program.id, { command: IepProgramCommand.REOPEN_SECTION, section, expected_version: program.version }, teacher);
    program = await IepProgramService.saveSection(program.id, section, IEP_PROGRAM_SECTION_SCHEMAS[section].parse(content[section]), program.version, teacher);
    program = await IepProgramService.command(program.id, { command: IepProgramCommand.MARK_DONE, section, expected_version: program.version }, teacher);
  }
  return program;
}

// The coordinator approves it, which makes its short term goals the goals of the weeks, and the parent agrees. The approval is dated to `openedOn`:
// the weeks before it ask for nothing.
export async function approvePlanIep({ program, openedOn, parent, teacher, coordinator }: { program: IepProgramResponse; openedOn: string; parent: string; teacher: AuthPrincipal; coordinator: AuthPrincipal }): Promise<void> {
  const approved = await IepProgramService.command(program.id, { command: IepProgramCommand.APPROVE, expected_version: program.version }, coordinator);
  await IepProgramService.saveSection(program.id, IepProgramSection.CONSENT, { decision: IepConsentDecision.AGREE, name: parent, date: openedOn }, approved.version, teacher);
  // Eight in the morning at the school, each change a second after the one before it so their order stays.
  const at = Date.parse(`${openedOn}T01:00:00Z`);
  await prismaClient.iepProgram.update({ where: { id: program.id }, data: { submitted_at: new Date(at), approved_at: new Date(at) } });
  const changes = await prismaClient.iepProgramChange.findMany({ where: { program_id: program.id }, orderBy: [{ created_at: "asc" }, { id: "asc" }], select: { id: true } });
  for (const [index, change] of changes.entries()) await prismaClient.iepProgramChange.update({ where: { id: change.id }, data: { created_at: new Date(at + index * 1000) } });
}

// The goals of the weeks by the words of the short term goal they follow.
export async function goalsByStatement(planId: string, programId: string, teacher: AuthPrincipal): Promise<Map<string, string>> {
  const { content } = await IepProgramService.get(programId, teacher);
  const statementOf = new Map(content[IepProgramSection.GOALS].goals.flatMap((goal) => goal.short_goals.map((short) => [short.id as string, short.statement] as const)));
  const goals = await prismaClient.iepGoal.findMany({ where: { plan_id: planId }, select: { id: true, versions: { orderBy: { version: "desc" }, take: 1, select: { short_goal_id: true } } } });
  return new Map(
    goals.flatMap((goal) => {
      const statement = statementOf.get(goal.versions[0]?.short_goal_id ?? "");
      return statement === undefined ? [] : [[statement, goal.id] as const];
    }),
  );
}

export type WeekWork = { goalId: string; score: number; reached: boolean; strategy: string[]; outcome: string };
export type WeekWords = { strengths: string; challenges: string; special_note: string | null; home: string[] };
export type MonthWords = { narrative: string; recommendations: string[] };
type WeekArgs = { planId: string; week: SeedWeek; work: WeekWork[]; words: WeekWords; month?: MonthWords; teacher: AuthPrincipal };

// The goals of the week are picked (those of the week before come over by themselves) and its evidence is kept as a draft.
export async function draftWeek({ planId, week, work, words, month, teacher }: WeekArgs) {
  if ((await prismaClient.iepWeeklyEvidence.count({ where: { plan_id: planId, week_starting: parseIsoDate(week.start) } })) > 0) throw new Error(`The week of ${week.start} already has evidence; choose another month or student.`);
  await IepWeekGoalService.pick(planId, week.start, { goal_ids: work.map((item) => item.goalId) }, teacher);
  const goals = await prismaClient.iepGoal.findMany({ where: { id: { in: work.map((item) => item.goalId) } }, select: { id: true, lifecycle_version: true } });
  const versionOf = new Map(goals.map((goal) => [goal.id, goal.lifecycle_version]));
  const body = {
    week_starting: week.start,
    entries: work.map((item) => ({ goal_id: item.goalId, expected_goal_lifecycle_version: versionOf.get(item.goalId)!, score: item.score, achievement_confirmed: item.reached, strategy_support: item.strategy.join("\n"), response_outcome: item.outcome })),
    strengths: words.strengths,
    challenges: words.challenges,
    special_note: words.special_note,
    home_school_points: words.home,
    ...(week.last && month ? { month_observation: month.narrative, month_recommendations: month.recommendations } : {}),
  };
  await IepEvidenceService.save(planId, { ...body, expected_version: 0 }, teacher);
  return body;
}

// A flat picture of the work of a week, big enough to be kept as a photo of the evidence.
const picture = (index: number) =>
  sharp({ create: { width: 1600, height: 1200, channels: 3, background: ["#e8d5d7", "#d9e4ec", "#e4ead5"][index % 3]! } })
    .composite([{ input: Buffer.from(`<svg width="1600" height="1200" xmlns="http://www.w3.org/2000/svg"><rect x="320" y="260" width="960" height="680" rx="40" fill="#7e1518" opacity="0.85"/><circle cx="800" cy="600" r="210" fill="#ffffff" opacity="0.9"/></svg>`) }])
    .png()
    .toBuffer();

// A week written with a photo and sent to the coordinator.
export async function sentWeek({ photo, ...args }: WeekArgs & { photo: number }): Promise<void> {
  const { planId, week, work, teacher } = args;
  const body = await draftWeek(args);
  await IepAttachmentService.upload(planId, { week_starting: week.start }, new File([new Uint8Array(await picture(photo))], `work-${week.start}.png`, { type: "image/png" }), teacher);
  const saved = await prismaClient.iepWeeklyEvidence.findUniqueOrThrow({ where: { plan_id_week_starting: { plan_id: planId, week_starting: parseIsoDate(week.start) } }, select: { version: true } });
  await IepEvidenceService.submit(planId, { ...body, expected_version: saved.version }, teacher);
  // A goal is reached on the last day of its week, not on the day the seed runs.
  const reached = work.filter((item) => item.reached).map((item) => item.goalId);
  if (reached.length > 0) await prismaClient.iepGoal.updateMany({ where: { id: { in: reached } }, data: { achieved_at: new Date(`${week.end}T05:00:00Z`) } });
}

// The coordinator approves a week, which approves its weekly report and builds the reports over it.
export async function approveWeek(planId: string, week: SeedWeek, coordinator: AuthPrincipal): Promise<void> {
  const plan = await prismaClient.iepPlan.findUniqueOrThrow({ where: { id: planId }, select: { student_id: true } });
  const decided = await IepWeekReviewService.decide({ week_starting: week.start, student_ids: [plan.student_id], decision: "APPROVE" }, coordinator);
  if (decided.done.length === 0) throw new Error(`The week of ${week.start} was not approved: ${decided.skipped[0]?.reason ?? "unknown"}`);
}

export async function approvedWeek({ coordinator, ...args }: WeekArgs & { coordinator: AuthPrincipal; photo: number }): Promise<void> {
  await sentWeek(args);
  await approveWeek(args.planId, args.week, coordinator);
}
