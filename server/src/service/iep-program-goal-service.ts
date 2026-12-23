import { randomUUID } from "node:crypto";
import { IepProgramSection } from "../constants/iep-program";
import { IepAction, IepGoalReviewStatus, IepGoalStatus, IepReadiness, type Prisma } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import { parseIsoDate } from "../utils/date";
import { wordsOfShortGoal } from "../utils/iep-short-goal-words";
import { serializable } from "../utils/iep-transaction";
import type { IepProgramSections } from "../validation/iep-program-validation";

type Tx = Prisma.TransactionClient;

// The goals the weeks pick from are the short term goals of the approved Plan IEP. They are made in the plan of the year of the student,
// already approved, since the coordinator approved them with the document.
export class IepProgramGoalService {
  // `revise` also gives the goals already made the words the document has now; without it only the missing ones are made. One query at a
  // time, whatever the number of goals. Returns how many goals were made.
  static async sync(tx: Tx, programId: string, actorId: string, { revise }: { revise: boolean }): Promise<number> {
    const program = await tx.iepProgram.findUniqueOrThrow({ where: { id: programId }, select: { student_id: true, content: true, semester: { select: { id: true, academic_year_id: true } } } });
    const shorts = (program.content as unknown as IepProgramSections)[IepProgramSection.GOALS]?.goals.flatMap((goal) => goal.short_goals) ?? [];
    if (shorts.length === 0) return 0;
    const plan = await tx.iepPlan.findFirst({ where: { student_id: program.student_id, academic_year_id: program.semester.academic_year_id, closed_at: null }, select: { id: true, readiness: true, period_start: true } });
    if (!plan) return 0;
    const owners = await tx.studentSupport.findMany({ where: { student_id: program.student_id }, select: { member_person_id: true, member_name: true, member_email: true } });
    if (owners.length === 0) return 0;
    const first = await tx.iepWeek.findFirst({ where: { semester_id: program.semester.id }, orderBy: { start_date: "asc" }, select: { start_date: true } });
    const week = first && first.start_date > plan.period_start ? first.start_date : plan.period_start;
    const existing = await tx.iepGoal.findMany({
      where: { plan_id: plan.id },
      orderBy: [{ created_at: "asc" }, { id: "asc" }],
      select: {
        id: true,
        status: true,
        review_status: true,
        versions: { orderBy: { version: "desc" }, take: 1, select: { id: true, version: true, goal_text: true, strategy_support: true, short_goal_id: true, approved_at: true, baseline_score: true, baseline_response: true } },
      },
    });
    const following = new Map<string, (typeof existing)[number]>();
    for (const goal of existing) {
      const short = goal.versions[0]?.short_goal_id;
      if (short && !following.has(short)) following.set(short, goal);
    }

    const now = Date.now();
    const goals: Prisma.IepGoalCreateManyInput[] = [];
    const versions: (Prisma.IepGoalVersionCreateManyInput & { id: string })[] = [];
    const changes: Prisma.IepChangeCreateManyInput[] = [];
    // Goals already made whose latest words are the ones of the document but were not approved yet.
    const approved: { goalId: string; versionId: string }[] = [];
    for (const [index, short] of shorts.entries()) {
      const words = wordsOfShortGoal(short);
      const goal = following.get(short.id as string);
      const latest = goal?.versions[0];
      const version = { id: randomUUID(), ...words, short_goal_id: short.id as string, week_starting: week, approved_at: new Date(now), created_by_id: actorId };
      if (!goal || !latest) {
        const id = randomUUID();
        // The number of a goal follows the time it was made, so each is made a moment after the one before it.
        goals.push({ id, plan_id: plan.id, introduced_week: week, review_status: IepGoalReviewStatus.APPROVED, created_at: new Date(now + index) });
        versions.push({ ...version, goal_id: id, version: 1 });
        changes.push({ plan_id: plan.id, goal_id: id, action: IepAction.GOAL_ADDED, changed_by_id: actorId });
      } else if (revise && goal.status === IepGoalStatus.ACTIVE) {
        if (latest.goal_text !== words.goal_text || latest.strategy_support !== words.strategy_support) {
          versions.push({ ...version, goal_id: goal.id, version: latest.version + 1, baseline_score: latest.baseline_score, baseline_response: latest.baseline_response });
          changes.push({ plan_id: plan.id, goal_id: goal.id, action: IepAction.GOAL_REVISED, changed_by_id: actorId });
        } else if (latest.approved_at === null || goal.review_status !== IepGoalReviewStatus.APPROVED) {
          approved.push({ goalId: goal.id, versionId: latest.id });
          changes.push({ plan_id: plan.id, goal_id: goal.id, action: IepAction.GOAL_APPROVED, changed_by_id: actorId });
        }
      }
    }
    // The job leaves a plan the coordinator put back to draft as it is, unless it has goals to add.
    const ready = plan.readiness === IepReadiness.DRAFT && (revise || goals.length > 0);
    if (changes.length === 0 && !ready) return 0;

    const made = new Set(goals.map((goal) => goal.id));
    const revised = versions.filter((version) => !made.has(version.goal_id)).map((version) => version.goal_id);
    await tx.iepGoal.createMany({ data: goals });
    await tx.iepGoalVersion.createMany({ data: versions });
    await tx.iepGoalOwner.createMany({ data: versions.flatMap((version) => owners.map((owner) => ({ ...owner, version_id: version.id }))) });
    await tx.iepGoal.updateMany({ where: { id: { in: revised } }, data: { review_status: IepGoalReviewStatus.APPROVED, lifecycle_version: { increment: 1 } } });
    await tx.iepGoal.updateMany({ where: { id: { in: approved.map((item) => item.goalId) } }, data: { review_status: IepGoalReviewStatus.APPROVED } });
    await tx.iepGoalVersion.updateMany({ where: { id: { in: approved.map((item) => item.versionId) } }, data: { approved_at: new Date(now) } });
    if (ready) {
      // A goal written by hand was not in the document the coordinator approved: it waits to be decided on its own.
      const own = existing.filter((goal) => goal.status === IepGoalStatus.ACTIVE && goal.review_status === IepGoalReviewStatus.DRAFT && goal.versions[0]?.short_goal_id === null).map((goal) => goal.id);
      await tx.iepGoal.updateMany({ where: { id: { in: own } }, data: { review_status: IepGoalReviewStatus.PENDING_REVIEW } });
      changes.push({ plan_id: plan.id, action: IepAction.READINESS_CHANGED, changed_by_id: actorId });
    }
    await tx.iepPlan.update({ where: { id: plan.id }, data: { version: { increment: 1 }, ...(ready ? { readiness: IepReadiness.READY } : {}) } });
    await tx.iepChange.createMany({ data: changes });
    return goals.length;
  }

  // For the job: the approved Plan IEPs of a student whose semester is not over get the goals they miss, as when the plan of the year was
  // prepared after the approval.
  static async fill(studentId: string, today: string): Promise<number> {
    const programs = await prismaClient.iepProgram.findMany({
      where: { student_id: studentId, status: "APPROVED", semester: { end_date: { gte: parseIsoDate(today) } } },
      orderBy: { semester: { start_date: "asc" } },
      select: { id: true, approved_by_id: true, created_by_id: true },
    });
    let made = 0;
    for (const program of programs) made += await serializable((tx) => IepProgramGoalService.sync(tx, program.id, program.approved_by_id ?? program.created_by_id, { revise: false }));
    return made;
  }
}
