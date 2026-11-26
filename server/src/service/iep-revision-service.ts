import { IepRevisionMessage } from "../constants/iep";
import { ResponseError } from "../error/response-error";
import { IepEvidenceStatus, IepReportStatus, IepReportType, IepReviewDecision, IepRevisionTarget, type Prisma } from "../generated/prisma/client";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import type { IepRevisionResponse } from "../model/iep-evidence-model";
import { IepAccessService } from "./iep-access-service";
import { parseIsoDate } from "../utils/date";
import { serializable } from "../utils/iep-transaction";

type Db = Prisma.TransactionClient | typeof prismaClient;
export type RevisionItemRequest = { target: IepRevisionTarget; ref?: string | undefined; comment: string };

// The targets that name a goal, a point or a photo, and the ones that name the week as a whole.
const WITH_GRAIN: ReadonlySet<IepRevisionTarget> = new Set([IepRevisionTarget.SCORE, IepRevisionTarget.STRATEGY, IepRevisionTarget.RESPONSE, IepRevisionTarget.HOME_POINT, IepRevisionTarget.PHOTO]);
export const needsRef = (target: IepRevisionTarget) => WITH_GRAIN.has(target);

const keyOf = (item: { target: IepRevisionTarget; ref?: string | null | undefined }) => `${item.target}:${item.ref ?? ""}`;

// What the coordinator asks to be put right in the week of a weekly report, field by field, and what the SE teacher did about each. A week asked
// to be revised cannot be submitted again while one is open.
export class IepRevisionService {
  // The items must name something that is in the week: a goal with an entry, a point that is written, a photo of the week. Each only once.
  static async assertTargets(tx: Db, planId: string, week: Date, items: RevisionItemRequest[]) {
    const evidence = await tx.iepWeeklyEvidence.findUnique({ where: { plan_id_week_starting: { plan_id: planId, week_starting: week } }, select: { id: true, home_school_points: true, special_note: true } });
    if (!evidence) throw new ResponseError(400, IepRevisionMessage.TARGET_UNKNOWN);
    const entries = new Set((await tx.iepEvidenceEntry.findMany({ where: { evidence_id: evidence.id }, select: { goal_id: true } })).map((entry) => entry.goal_id));
    const photos = new Set((await tx.iepAttachment.findMany({ where: { evidence_id: evidence.id }, select: { id: true } })).map((photo) => photo.id));
    const seen = new Set<string>();
    for (const item of items) {
      if (seen.has(keyOf(item))) throw new ResponseError(400, IepRevisionMessage.DUPLICATE);
      seen.add(keyOf(item));
      const known =
        item.target === IepRevisionTarget.SCORE || item.target === IepRevisionTarget.STRATEGY || item.target === IepRevisionTarget.RESPONSE
          ? entries.has(item.ref ?? "")
          : item.target === IepRevisionTarget.HOME_POINT
            ? Number(item.ref) < evidence.home_school_points.length
            : item.target === IepRevisionTarget.PHOTO
              ? photos.has(item.ref ?? "")
              : item.target === IepRevisionTarget.SPECIAL_NOTE
                ? (evidence.special_note ?? "").trim() !== ""
                : true;
      if (!known) throw new ResponseError(400, IepRevisionMessage.TARGET_UNKNOWN);
    }
  }

  static create(tx: Db, reviewId: string, reportId: string, items: RevisionItemRequest[]) {
    return tx.iepRevisionItem.createMany({ data: items.map((item) => ({ review_id: reviewId, report_id: reportId, target: item.target, ref: item.ref ?? null, comment: item.comment })) });
  }

  // The revision that is asked of a week now: the one of the last review of its weekly report, while the report waits for the teacher.
  static async forWeek(db: Db, planId: string, week: string): Promise<IepRevisionResponse | null> {
    const report = await db.iepReport.findFirst({ where: { plan_id: planId, report_type: IepReportType.WEEKLY, period_start: parseIsoDate(week) }, select: { id: true, status: true } });
    if (!report || report.status !== IepReportStatus.REVISION_REQUESTED) return null;
    const review = await db.iepReportReview.findFirst({
      where: { report_id: report.id, decision: IepReviewDecision.COORDINATOR_REVISION_REQUESTED },
      orderBy: { created_at: "desc" },
      include: { actor: { select: { email: true, full_name: true } } },
    });
    if (!review) return null;
    const items = await db.iepRevisionItem.findMany({ where: { review_id: review.id }, orderBy: { created_at: "asc" } });
    return {
      review_id: review.id,
      requested_at: review.created_at.toISOString(),
      requested_by: review.actor.full_name ?? review.actor.email.split("@")[0]!,
      note: review.comment,
      items: items.map((item) => ({ id: item.id, target: item.target, ref: item.ref, comment: item.comment, resolved: item.resolved_at !== null })),
    };
  }

  // Items of a week that the teacher has not marked fixed: the week is not submitted while there are any.
  static async openCount(tx: Db, planId: string, week: string): Promise<number> {
    const revision = await IepRevisionService.forWeek(tx, planId, week);
    return revision ? revision.items.filter((item) => !item.resolved).length : 0;
  }

  // The SE teacher of the student marks an item fixed, or open again, while the week is a draft.
  static async resolve(itemId: string, resolved: boolean, principal: AuthPrincipal) {
    const found = await prismaClient.iepRevisionItem.findUnique({ where: { id: itemId }, select: { id: true, review: { select: { report: { select: { plan_id: true, period_start: true, student_id: true, status: true } } } } } });
    if (!found) throw new ResponseError(404, IepRevisionMessage.NOT_FOUND);
    const report = found.review.report;
    await IepAccessService.assertCanWrite(report.student_id, principal);
    if (report.status !== IepReportStatus.REVISION_REQUESTED || !report.plan_id) throw new ResponseError(409, IepRevisionMessage.NOT_OPEN);
    const week = await prismaClient.iepWeeklyEvidence.findUnique({ where: { plan_id_week_starting: { plan_id: report.plan_id, week_starting: report.period_start } }, select: { status: true } });
    if (!week || week.status !== IepEvidenceStatus.DRAFT) throw new ResponseError(409, IepRevisionMessage.NOT_OPEN);
    await serializable(async (tx) => {
      await tx.iepRevisionItem.update({ where: { id: itemId }, data: { resolved_at: resolved ? new Date() : null, resolved_by_id: resolved ? principal.user.id : null } });
    });
    return { resolved };
  }
}
