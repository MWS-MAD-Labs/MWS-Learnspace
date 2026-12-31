import { AuthErrorMessage } from "../constants/auth";
import { IepProgramErrorMessage } from "../constants/iep-program";
import { IepNarrativeErrorMessage, ReviewBlock } from "../constants/iep-narrative";
import { LIMITS } from "../constants/limits";
import { ResponseError } from "../error/response-error";
import { IepProgramStatus, ReviewKind } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import type { IepProgramResponse } from "../model/iep-program-model";
import { Permission } from "../permissions";
import { IepAccessService } from "./iep-access-service";
import { ReviewChainService, type ReviewChain } from "./review-chain-service";

type Program = { id: string; student_id: string; status: IepProgramStatus; review_phase: number };

// Where the review of a Plan IEP stands for one person. `phase` is the one that holds it, null while it is not in review.
export type ProgramReview = {
  chain: ReviewChain;
  phase: number | null;
  approved: ReadonlySet<string>;
  blocked: ReviewBlock | null;
  // They support the student, so they are never in `chain`.
  own: boolean;
  may: boolean;
  // Reads the points before they are sent: a reviewer of any phase, or a coordinator of the unit.
  seesPoints: boolean;
};

// Who reviews a Plan IEP: the phases Report Setup holds for the unit, one after the other, the last one the Principal Sign-off. A unit with none set
// keeps its coordinators, and one approval of theirs is enough.
export class IepProgramReviewService {
  static async of(program: Program, principal: AuthPrincipal): Promise<ProgramReview> {
    const { chain, supporters } = await ReviewChainService.forStudent(program.student_id, ReviewKind.IEP_PROGRAM);
    const reviewing = program.status === IepProgramStatus.IN_REVIEW;
    const guide = await IepAccessService.canGuide(program.student_id, principal);
    if (chain.fallback) return { chain, phase: null, approved: new Set(), blocked: null, own: false, may: reviewing && guide, seesPoints: guide };
    const own = supporters.has(principal.user.id);
    const { id, permissions } = principal.user;
    const seesPoints = !own && (guide || chain.phases.some((_, index) => ReviewChainService.may(chain, index, id, permissions)));
    if (!reviewing) return { chain, phase: null, approved: new Set(), blocked: null, own, may: false, seesPoints };
    const phase = ReviewChainService.current(chain, program.review_phase);
    const rows = await prismaClient.iepProgramApproval.findMany({ where: { program_id: program.id, phase }, select: { user_id: true } });
    const approved = new Set(rows.map((row) => row.user_id));
    const blocked = ReviewChainService.blocked(chain, phase);
    return { chain, phase, approved, blocked, own, may: !blocked && !approved.has(id) && ReviewChainService.may(chain, phase, id, permissions), seesPoints };
  }

  // Lets through whoever decides on the IEP now, and answers the others with why not.
  static async assertReviewer(program: Program, principal: AuthPrincipal): Promise<ProgramReview> {
    await IepAccessService.assertCanRead(program.student_id, principal);
    const review = await IepProgramReviewService.of(program, principal);
    if (review.chain.fallback) {
      await IepAccessService.assertCanGuide(program.student_id, principal);
      return review;
    }
    if (review.own) throw new ResponseError(403, IepProgramErrorMessage.OWN_STUDENT);
    if (!review.seesPoints) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
    if (review.phase === null) throw new ResponseError(409, IepProgramErrorMessage.NOT_IN_REVIEW);
    if (review.blocked) throw new ResponseError(409, review.blocked === ReviewBlock.NO_SIGN_OFF ? IepNarrativeErrorMessage.NO_SIGN_OFF : IepNarrativeErrorMessage.NO_REVIEWER_LEFT);
    if (review.approved.has(principal.user.id)) throw new ResponseError(409, IepNarrativeErrorMessage.ALREADY_APPROVED);
    if (!review.may) throw new ResponseError(403, IepProgramErrorMessage.NOT_YOUR_PHASE);
    return review;
  }

  // Where one more approval takes the IEP: it waits for the others of the phase, goes to the next phase, or is approved.
  static after(review: ProgramReview, userId: string): { final: boolean; phase: number } {
    if (review.chain.fallback || review.phase === null) return { final: true, phase: 0 };
    if (ReviewChainService.pending(review.chain, review.phase, new Set([...review.approved, userId])) > 0) return { final: false, phase: review.phase };
    const last = review.phase === ReviewChainService.count(review.chain) - 1;
    return { final: last, phase: last ? 0 : review.phase + 1 };
  }

  // The phases as the page shows them; none while the unit has none set.
  static response({ chain, phase, approved, blocked }: ProgramReview): IepProgramResponse["review"] {
    return {
      phases: chain.phases.map((row, index) => ({ position: row.position, name: row.name ?? null, reviewers: row.reviewers.map((user) => ({ ...user, approved: phase !== null && (index < phase || (index === phase && approved.has(user.id))) })) })),
      phase,
      blocked,
    };
  }

  // The students whose Plan IEP waits for this person, one entry for each IEP.
  static async awaiting(principal: AuthPrincipal): Promise<string[]> {
    return (await IepProgramReviewService.awaitingPrograms(principal)).map((program) => program.student_id);
  }

  // `held` is the phase that waits for them, null where the coordinators decide.
  static async awaitingPrograms(principal: AuthPrincipal): Promise<{ id: string; student_id: string; held: ReviewChain["phases"][number] | null }[]> {
    if (!principal.user.permissions.includes(Permission.IEP_MANAGE) && !principal.user.permissions.includes(Permission.IEP_APPROVE)) return [];
    const programs = await prismaClient.iepProgram.findMany({
      where: { status: IepProgramStatus.IN_REVIEW, student: await IepAccessService.reach(principal) },
      select: { id: true, student_id: true, status: true, review_phase: true },
      take: LIMITS.IEP_REVIEW_AWAITING_MAX,
    });
    const waiting = [];
    for (const program of programs) {
      const review = await IepProgramReviewService.of(program, principal);
      if (review.may) waiting.push({ id: program.id, student_id: program.student_id, held: review.phase === null ? null : review.chain.phases[review.phase]! });
    }
    return waiting;
  }
}
