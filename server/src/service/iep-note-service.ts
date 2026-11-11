import { IepErrorMessage } from "../constants/iep";
import { LIMITS } from "../constants/limits";
import { ResponseError } from "../error/response-error";
import { IepAction } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import type { IepDesignResponse } from "../model/iep-model";
import { serializable } from "../utils/iep-transaction";
import type { IepNoteRequest } from "../validation/iep-validation";
import { IepAccessService } from "./iep-access-service";
import { IepService } from "./iep-service";

// What the coordinator suggests about a plan or one of its goals. The SE teacher resolves a note once it was dealt with.
export class IepNoteService {
  static async add(planId: string, request: IepNoteRequest, principal: AuthPrincipal): Promise<IepDesignResponse> {
    const studentId = await IepNoteService.studentOfPlan(planId);
    await IepAccessService.assertCanGuide(studentId, principal);
    await serializable(async (tx) => {
      const plan = await tx.iepPlan.findUnique({ where: { id: planId }, select: { id: true, closed_at: true } });
      if (!plan) throw new ResponseError(404, IepErrorMessage.PLAN_NOT_FOUND);
      if (plan.closed_at !== null) throw new ResponseError(409, IepErrorMessage.PLAN_CLOSED);
      if (request.goal_id !== null && (await tx.iepGoal.count({ where: { id: request.goal_id, plan_id: plan.id } })) === 0) {
        throw new ResponseError(404, IepErrorMessage.GOAL_NOT_FOUND);
      }
      const note = await tx.iepPlanNote.create({ data: { plan_id: plan.id, goal_id: request.goal_id, text: request.text, author_id: principal.user.id } });
      await tx.iepPlan.update({ where: { id: plan.id }, data: { version: { increment: 1 } } });
      await tx.iepChange.create({ data: { plan_id: plan.id, goal_id: request.goal_id, action: IepAction.NOTE_ADDED, reason: note.text.slice(0, LIMITS.IEP_REASON_MAX), changed_by_id: principal.user.id } });
    });
    return IepService.getPlan(planId, principal);
  }

  // The SE teacher says a note was dealt with, usually after a new version of the goal.
  static async resolve(noteId: string, principal: AuthPrincipal): Promise<IepDesignResponse> {
    const found = await IepNoteService.studentOf(noteId);
    await IepAccessService.assertCanWrite(found.student_id, principal);
    await serializable(async (tx) => {
      const note = await tx.iepPlanNote.findUnique({ where: { id: noteId }, select: { id: true, plan_id: true, goal_id: true, text: true, resolved_at: true } });
      if (!note) throw new ResponseError(404, IepErrorMessage.NOTE_NOT_FOUND);
      if (note.resolved_at !== null) throw new ResponseError(409, IepErrorMessage.NOTE_RESOLVED);
      await tx.iepPlanNote.update({ where: { id: noteId }, data: { resolved_at: new Date(), resolved_by_id: principal.user.id } });
      await tx.iepPlan.update({ where: { id: note.plan_id }, data: { version: { increment: 1 } } });
      await tx.iepChange.create({ data: { plan_id: note.plan_id, goal_id: note.goal_id, action: IepAction.NOTE_RESOLVED, reason: note.text.slice(0, LIMITS.IEP_REASON_MAX), changed_by_id: principal.user.id } });
    });
    return IepService.getPlan(found.plan_id, principal);
  }

  // The coordinator who wrote a note takes it back while it is still open.
  static async withdraw(noteId: string, principal: AuthPrincipal): Promise<IepDesignResponse> {
    const found = await IepNoteService.studentOf(noteId);
    const studentId = found.student_id;
    await IepAccessService.assertCanGuide(studentId, principal);
    await serializable(async (tx) => {
      const note = await tx.iepPlanNote.findUnique({ where: { id: noteId }, select: { id: true, plan_id: true, goal_id: true, text: true, resolved_at: true, author_id: true } });
      if (!note) throw new ResponseError(404, IepErrorMessage.NOTE_NOT_FOUND);
      if (note.author_id !== principal.user.id) throw new ResponseError(403, IepErrorMessage.NOTE_NOT_YOURS);
      if (note.resolved_at !== null) throw new ResponseError(409, IepErrorMessage.NOTE_RESOLVED);
      await tx.iepPlanNote.delete({ where: { id: noteId } });
      await tx.iepPlan.update({ where: { id: note.plan_id }, data: { version: { increment: 1 } } });
      await tx.iepChange.create({ data: { plan_id: note.plan_id, goal_id: note.goal_id, action: IepAction.NOTE_WITHDRAWN, reason: note.text.slice(0, LIMITS.IEP_REASON_MAX), changed_by_id: principal.user.id } });
    });
    return IepService.getPlan(found.plan_id, principal);
  }

  private static async studentOf(noteId: string): Promise<{ student_id: string; plan_id: string }> {
    const note = await prismaClient.iepPlanNote.findUnique({ where: { id: noteId }, select: { plan_id: true, plan: { select: { student_id: true } } } });
    if (!note) throw new ResponseError(404, IepErrorMessage.NOTE_NOT_FOUND);
    return { student_id: note.plan.student_id, plan_id: note.plan_id };
  }

  private static async studentOfPlan(planId: string): Promise<string> {
    const plan = await prismaClient.iepPlan.findUnique({ where: { id: planId }, select: { student_id: true } });
    if (!plan) throw new ResponseError(404, IepErrorMessage.PLAN_NOT_FOUND);
    return plan.student_id;
  }
}
