import { LIMITS } from "../constants/limits";
import { IepWeekSubmitSkip } from "../constants/iep";
import { IepEvidenceReview, IepEvidenceStatus, IepGoalStatus } from "../generated/prisma/client";
import { ResponseError } from "../error/response-error";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import { parseIsoDate } from "../utils/date";
import type { IepEvidenceSubmitRequest } from "../validation/iep-evidence-validation";
import { IepAccessService } from "./iep-access-service";
import { IepEvidenceService } from "./iep-evidence-service";
import { IepWeekReviewerService } from "./iep-week-reviewer-service";
import { goalIsIn, pickedGoalIds, weekUnitsOf } from "./iep-week-goal-picked";

export type IepWeekSubmitRow = { student: { id: string; full_name: string }; plan_id: string; goals: number; scored: number; written: number; notes_ready: boolean; last_week: boolean; documents: number; submitted: boolean; ready: boolean; review_status: IepEvidenceReview | null; review_note: string | null };
export type IepWeekSubmitResponse = { week_starting: string; items: IepWeekSubmitRow[] };

type Draft = { row: IepWeekSubmitRow; request: IepEvidenceSubmitRequest | null };

// Where each student of the person stands for the week: scored, written about, documents, and so ready to be sent for review or not.
// With `all`, the students and goals of everyone the person reaches, for the coordinator who reviews the week.
async function draftsOf(week: string, principal: AuthPrincipal, all = false): Promise<Draft[]> {
  const students = await prismaClient.student.findMany({
    where: { AND: [await IepAccessService.reach(principal), all ? {} : { supports: { some: { member_person_id: principal.claims.sub } } }] },
    select: { id: true, full_name: true },
    orderBy: [{ full_name: "asc" }, { id: "asc" }],
  });
  const plans = await prismaClient.iepPlan.findMany({ where: { student_id: { in: students.map((s) => s.id) }, closed_at: null, period_start: { lte: parseIsoDate(week) }, period_end: { gte: parseIsoDate(week) } }, select: { id: true, student_id: true, period_start: true, period_end: true, weeks: true } });
  const drafts: Draft[] = [];
  for (const plan of plans) {
    const student = students.find((s) => s.id === plan.student_id)!;
    const picked = await pickedGoalIds(prismaClient, plan.id, week);
    const goals = (
      await prismaClient.iepGoal.findMany({
        where: { plan_id: plan.id, status: IepGoalStatus.ACTIVE, ...(all ? {} : { versions: { some: { owners: { some: { member_person_id: principal.claims.sub } } } } }) },
        select: { id: true, lifecycle_version: true, introduced_week: true },
      })
    ).filter((goal) => (picked ? picked.has(goal.id) : goalIsIn(goal, plan, week)));
    const evidence = await prismaClient.iepWeeklyEvidence.findUnique({
      where: { plan_id_week_starting: { plan_id: plan.id, week_starting: parseIsoDate(week) } },
      select: { version: true, status: true, review_status: true, review_note: true, strengths: true, challenges: true, special_note: true, home_school_points: true, month_observation: true, month_recommendations: true, entries: { select: { goal_id: true, score: true, achievement_confirmed: true, strategy_support: true, response_outcome: true } }, _count: { select: { attachments: true } } },
    });
    const entries = (evidence?.entries ?? []).filter((entry) => goals.some((goal) => goal.id === entry.goal_id));
    const written = entries.filter((entry) => entry.response_outcome !== "" && entry.strategy_support !== "").length;
    // The last week of the month also asks for the observation and the recommendations of the month.
    const last = (await weekUnitsOf(plan)).find((unit) => unit.start === week)?.last ?? false;
    const monthReady = !last || (!!evidence && (evidence.month_observation ?? "") !== "" && evidence.month_recommendations.length > 0);
    const notesReady = !!evidence && evidence.strengths !== "" && evidence.challenges !== "" && evidence.home_school_points.length > 0 && monthReady;
    const submitted = evidence?.status === IepEvidenceStatus.SUBMITTED;
    const photosReady = (evidence?._count.attachments ?? 0) >= LIMITS.IEP_ATTACHMENTS_MIN;
    const ready = !!evidence && !submitted && goals.length > 0 && entries.length === goals.length && written === goals.length && notesReady && photosReady;
    const request: IepEvidenceSubmitRequest | null =
      ready && evidence
        ? {
            week_starting: week,
            expected_version: evidence.version,
            strengths: evidence.strengths,
            challenges: evidence.challenges,
            special_note: evidence.special_note,
            home_school_points: evidence.home_school_points,
            entries: entries.map((entry) => ({ goal_id: entry.goal_id, expected_goal_lifecycle_version: goals.find((goal) => goal.id === entry.goal_id)!.lifecycle_version, score: entry.score, achievement_confirmed: entry.achievement_confirmed, strategy_support: entry.strategy_support, response_outcome: entry.response_outcome })),
          }
        : null;
    drafts.push({ row: { student, plan_id: plan.id, goals: goals.length, scored: entries.length, written, notes_ready: notesReady, last_week: last, documents: evidence?._count.attachments ?? 0, submitted, ready, review_status: evidence?.review_status ?? (submitted ? IepEvidenceReview.APPROVED : null), review_note: evidence?.review_note ?? null }, request });
  }
  return drafts;
}

// The week of all the students of the SE teacher sent for review at once: each submission is the one of the student's own page, so the reviewers see no difference.
export class IepWeekSubmitService {
  static async get(week: string, principal: AuthPrincipal): Promise<IepWeekSubmitResponse> {
    return { week_starting: week, items: (await draftsOf(week, principal)).map((draft) => draft.row) };
  }

  // The week of every student whose weeks the person reviews, with where the review stands.
  static async review(week: string, principal: AuthPrincipal): Promise<IepWeekSubmitResponse> {
    const rows = (await draftsOf(week, principal, true)).map((draft) => draft.row).filter((row) => row.goals > 0);
    const reviewers = await IepWeekReviewerService.of(rows.map((row) => row.student.id), principal);
    return { week_starting: week, items: rows.filter((row) => reviewers.get(row.student.id)?.may) };
  }

  static async submit(week: string, principal: AuthPrincipal): Promise<{ submitted: string[]; skipped: { student_id: string; reason: IepWeekSubmitSkip }[] }> {
    const submitted: string[] = [];
    const skipped: { student_id: string; reason: IepWeekSubmitSkip }[] = [];
    for (const draft of await draftsOf(week, principal)) {
      const id = draft.row.student.id;
      if (draft.row.submitted) skipped.push({ student_id: id, reason: IepWeekSubmitSkip.ALREADY_SUBMITTED });
      else if (!draft.request) skipped.push({ student_id: id, reason: IepWeekSubmitSkip.NOT_READY });
      else {
        try {
          await IepEvidenceService.submit(draft.row.plan_id, draft.request, principal);
          submitted.push(id);
        } catch (error) {
          if (!(error instanceof ResponseError)) throw error;
          skipped.push({ student_id: id, reason: IepWeekSubmitSkip.REFUSED });
        }
      }
    }
    return { submitted, skipped };
  }
}
