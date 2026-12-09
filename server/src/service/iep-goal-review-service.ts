import { IepErrorMessage } from "../constants/iep";
import { IepGoalDecision, IepYearlyErrorMessage } from "../constants/iep-yearly";
import { LIMITS } from "../constants/limits";
import { ResponseError } from "../error/response-error";
import { IepAction, IepGoalReviewStatus, IepNoteField } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import type { IepDesignResponse } from "../model/iep-model";
import { formatIsoDate } from "../utils/date";
import { serializable } from "../utils/iep-transaction";
import type { IepYearlyGoalReviewRequest } from "../validation/iep-yearly-validation";
import { IepAccessService } from "./iep-access-service";
import { IepService } from "./iep-service";

// The coordinator decides a goal one by one: approved, it can be picked for a week; sent back, it returns to the teacher with a note.
export class IepGoalReviewService {
  static async review(goalId: string, request: IepYearlyGoalReviewRequest, principal: AuthPrincipal): Promise<IepDesignResponse> {
    const goal = await prismaClient.iepGoal.findUnique({ where: { id: goalId }, select: { plan_id: true, introduced_week: true, plan: { select: { student_id: true } } } });
    if (!goal) throw new ResponseError(404, IepErrorMessage.GOAL_NOT_FOUND);
    await IepAccessService.assertCanGuide(goal.plan.student_id, principal);
    await serializable(async (tx) => {
      const row = await tx.iepGoal.findUniqueOrThrow({ where: { id: goalId }, select: { lifecycle_version: true, review_status: true, plan: { select: { closed_at: true } } } });
      if (row.plan.closed_at !== null) throw new ResponseError(409, IepErrorMessage.PLAN_CLOSED);
      if (row.lifecycle_version !== request.expected_lifecycle_version) throw new ResponseError(409, IepErrorMessage.VERSION_CONFLICT);
      if (row.review_status !== IepGoalReviewStatus.PENDING_REVIEW) throw new ResponseError(409, IepYearlyErrorMessage.GOAL_NOT_PENDING_REVIEW);
      const approved = request.decision === IepGoalDecision.APPROVE;
      await tx.iepGoal.update({ where: { id: goalId }, data: { review_status: approved ? IepGoalReviewStatus.APPROVED : IepGoalReviewStatus.DRAFT } });
      // The words approved are the latest ones; from now they are the ones in force.
      if (approved) {
        const latest = await tx.iepGoalVersion.findFirstOrThrow({ where: { goal_id: goalId }, orderBy: { version: "desc" }, select: { id: true } });
        await tx.iepGoalVersion.update({ where: { id: latest.id }, data: { approved_at: new Date() } });
      }
      // A goal sent back keeps the words of the coordinator as a note, which the teacher resolves before the plan is marked ready again.
      if (!approved) await tx.iepPlanNote.create({ data: { plan_id: goal.plan_id, goal_id: goalId, field: IepNoteField.BOTH, text: request.comment, author_id: principal.user.id } });
      await tx.iepPlan.update({ where: { id: goal.plan_id }, data: { version: { increment: 1 } } });
      await tx.iepChange.create({
        data: {
          plan_id: goal.plan_id,
          goal_id: goalId,
          action: approved ? IepAction.GOAL_APPROVED : IepAction.GOAL_REVISION_REQUESTED,
          reason: approved ? null : request.comment.slice(0, LIMITS.IEP_REASON_MAX),
          changed_by_id: principal.user.id,
        },
      });
    });
    // The design of the week the goal was written for, where it is listed.
    return IepService.getPlan(goal.plan_id, principal, goal.introduced_week ? formatIsoDate(goal.introduced_week) : undefined);
  }
}
