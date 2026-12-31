import { IepEvidenceReview, IepEvidenceStatus, ReviewKind } from "../generated/prisma/client";
import { LIMITS } from "../constants/limits";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import { Permission } from "../permissions";
import { IepAccessService } from "./iep-access-service";
import { ReviewChainService, type ReviewChain } from "./review-chain-service";

// `may`: the person decides on the weeks of the student. `own`: they support the student, so another reviewer does. `blocked`: nobody set can.
export type WeekReviewer = { may: boolean; own: boolean; blocked: boolean };

// Who reviews the weeks of a student: the reviewers Report Setup holds for the unit, one of them is enough, never whoever supports the student. A unit
// with none set keeps its coordinators (iep.manage). The caller checks that the student is in reach.
export class IepWeekReviewerService {
  static async of(studentIds: readonly string[], principal: AuthPrincipal): Promise<Map<string, WeekReviewer>> {
    const students = await prismaClient.student.findMany({
      where: { id: { in: [...studentIds] } },
      select: { id: true, class: { select: { grade: { select: { unit_id: true } } } }, supports: { select: { member_person_id: true } } },
    });
    const people = [...new Set(students.flatMap((student) => student.supports.map((row) => row.member_person_id)))];
    const users = new Map((await prismaClient.user.findMany({ where: { central_person_id: { in: people } }, select: { id: true, central_person_id: true } })).map((user) => [user.central_person_id, user.id]));
    const chains = new Map<string | null, ReviewChain>();
    const result = new Map<string, WeekReviewer>();
    for (const student of students) {
      const unitId = student.class?.grade.unit_id ?? null;
      if (!chains.has(unitId)) chains.set(unitId, await ReviewChainService.forUnit(unitId, ReviewKind.IEP_WEEKLY));
      const chain = chains.get(unitId)!;
      if (chain.fallback) {
        result.set(student.id, { may: principal.user.permissions.includes(Permission.IEP_MANAGE), own: false, blocked: false });
        continue;
      }
      const supporters = new Set(student.supports.flatMap((row) => users.get(row.member_person_id) ?? []));
      const left = ReviewChainService.excluding(chain, supporters);
      result.set(student.id, {
        may: ReviewChainService.may(left, 0, principal.user.id, principal.user.permissions),
        own: supporters.has(principal.user.id),
        blocked: chain.unsigned === true || left.phases[0]!.reviewers.length === 0,
      });
    }
    return result;
  }

  // The students with weeks that wait for this person, one entry for each week.
  static async awaiting(principal: AuthPrincipal): Promise<string[]> {
    return (await IepWeekReviewerService.awaitingWeeks(principal)).map((week) => week.student_id);
  }

  static async awaitingWeeks(principal: AuthPrincipal): Promise<{ id: string; student_id: string }[]> {
    if (!principal.user.permissions.includes(Permission.IEP_MANAGE)) return [];
    const weeks = await prismaClient.iepWeeklyEvidence.findMany({
      where: { status: IepEvidenceStatus.SUBMITTED, review_status: IepEvidenceReview.IN_REVIEW, student: await IepAccessService.reach(principal) },
      select: { id: true, student_id: true },
      take: LIMITS.IEP_REVIEW_AWAITING_MAX,
    });
    const reviewers = await IepWeekReviewerService.of([...new Set(weeks.map((week) => week.student_id))], principal);
    return weeks.filter((week) => reviewers.get(week.student_id)?.may);
  }
}
