import { AuthErrorMessage } from "../constants/auth";
import { IepErrorMessage, IepReviewCommand, isDeliveredBySchedule } from "../constants/iep";
import { IEP_NARRATIVE_PARTS, IEP_REVIEW_KIND, IepNarrativeErrorMessage } from "../constants/iep-narrative";
import { LIMITS } from "../constants/limits";
import { ResponseError } from "../error/response-error";
import { IepNarrativeDecision, IepNarrativePart, IepNarrativeStatus, IepReportStatus, IepReportType, type Prisma } from "../generated/prisma/client";
import { logger } from "../lib/logger";
import { prismaClient } from "../lib/prisma";
import type { AuthPrincipal } from "../model/auth-model";
import type { IepReportSnapshot } from "../model/iep-report-model";
import type { IepNarrativeReviewResponse, IepNarrativeSectionResponse, IepReportNarrativeResponse } from "../model/iep-report-narrative-model";
import type { ReviewPhaseResponse } from "../model/class-narrative-model";
import { serializable } from "../utils/iep-transaction";
import type { IepNarrativeDecisionRequest, IepNarrativeSaveRequest } from "../validation/iep-report-narrative-validation";
import { IepReportNarrativeValidation } from "../validation/iep-report-narrative-validation";
import { IepAccessService } from "./iep-access-service";
import { IepCoverageService } from "./iep-coverage-service";
import { IepReportAutomationService } from "./iep-report-automation-service";
import { IepReportDeliveryService } from "./iep-report-delivery-service";
import { IepReportReviewService } from "./iep-report-review-service";
import { loadReport, reportCore, staleIds } from "./iep-report-query";
import { ReviewChainService, type ReviewChain } from "./review-chain-service";

type Tx = Prisma.TransactionClient;
const WRITABLE: IepNarrativeStatus[] = [IepNarrativeStatus.DRAFT, IepNarrativeStatus.REVISION_REQUESTED];
const WEEK_PARTS = new Set<IepNarrativePart>(IEP_NARRATIVE_PARTS[IepReportType.WEEKLY]);

type Context = {
  report: Awaited<ReturnType<typeof loadReport>>;
  chain: ReviewChain;
  canWrite: boolean;
  userId: string;
};

// The narrative of an IEP report: the SE teacher of the student writes its cards, marks each as done, and when all are done it goes to the reviewers of
// the unit, phase by phase. A phase passes when every reviewer in it approved. The last approval approves the report and schedules it for the guardians.
export class IepReportNarrativeService {
  // The person reads the report as for any IEP report, or reviews it in a phase of the unit.
  private static async context(reportId: string, principal: AuthPrincipal): Promise<Context> {
    const report = await loadReport(prismaClient, reportId);
    const student = await prismaClient.student.findUnique({ where: { id: report.student_id }, select: { class: { select: { grade: { select: { unit_id: true } } } } } });
    const chain = await ReviewChainService.forUnit(student?.class?.grade.unit_id ?? null, IEP_REVIEW_KIND[report.report_type]);
    const reviewer = chain.phases.some((phase) => phase.reviewers.some((row) => row.id === principal.user.id));
    if (!reviewer) await IepAccessService.assertCanRead(report.student_id, principal);
    return { report, chain, canWrite: await IepAccessService.canWrite(report.student_id, principal), userId: principal.user.id };
  }

  private static latest(report: Context["report"]): IepReportSnapshot {
    return report.versions[0]!.snapshot as unknown as IepReportSnapshot;
  }

  // The words of a week are the ones of its evidence; the other cards are the ones written here, or the ones the summary already holds.
  private static async values(context: Context, sections: { part: IepNarrativePart; value: unknown }[]): Promise<Map<IepNarrativePart, unknown>> {
    const { report } = context;
    const values = new Map<IepNarrativePart, unknown>(sections.map((row) => [row.part, row.value]));
    if (report.report_type === IepReportType.WEEKLY) {
      const evidence = report.plan_id ? await prismaClient.iepWeeklyEvidence.findUnique({ where: { plan_id_week_starting: { plan_id: report.plan_id, week_starting: report.period_start } }, select: { strengths: true, challenges: true, special_note: true, home_school_points: true } }) : null;
      values.set(IepNarrativePart.STRENGTHS, evidence?.strengths ?? "");
      values.set(IepNarrativePart.CHALLENGES, evidence?.challenges ?? "");
      values.set(IepNarrativePart.SPECIAL_NOTE, evidence?.special_note ?? "");
      values.set(IepNarrativePart.HOME_SCHOOL_POINTS, evidence?.home_school_points ?? []);
      return values;
    }
    const snapshot = IepReportNarrativeService.latest(report);
    if (!values.has(IepNarrativePart.NARRATIVE)) values.set(IepNarrativePart.NARRATIVE, snapshot.narrative ?? "");
    if (!values.has(IepNarrativePart.RECOMMENDATIONS)) values.set(IepNarrativePart.RECOMMENDATIONS, snapshot.recommendations ?? []);
    if (!values.has(IepNarrativePart.GOAL_NOTES)) values.set(IepNarrativePart.GOAL_NOTES, snapshot.goal_notes ?? []);
    return values;
  }

  static async get(reportId: string, principal: AuthPrincipal): Promise<IepReportNarrativeResponse> {
    const context = await IepReportNarrativeService.context(reportId, principal);
    const { report, chain } = context;
    const narrative = await prismaClient.iepNarrative.findUnique({ where: { report_id: reportId }, select: { id: true, status: true, version: true, review_phase: true } });
    const stored = narrative ? await prismaClient.iepNarrativeSection.findMany({ where: { narrative_id: narrative.id }, select: { part: true, value: true, version: true, done_at: true } }) : [];
    const values = await IepReportNarrativeService.values(context, stored);
    const status = narrative?.status ?? IepNarrativeStatus.DRAFT;
    const writing = context.canWrite && WRITABLE.includes(status);
    const sections = IEP_NARRATIVE_PARTS[report.report_type].map((part): IepNarrativeSectionResponse => {
      const row = stored.find((item) => item.part === part);
      return { part, value: values.get(part), version: row?.version ?? 1, done: row?.done_at != null, can_write: writing && row?.done_at == null };
    });
    const holding = status === IepNarrativeStatus.EDITOR_REVIEW && !chain.fallback ? ReviewChainService.current(chain, narrative!.review_phase) : null;
    const approvals = narrative && holding !== null ? await prismaClient.iepNarrativeApproval.findMany({ where: { narrative_id: narrative.id, phase: holding }, select: { user_id: true } }) : [];
    const approved = new Set(approvals.map((row) => row.user_id));
    const mayDecide = holding !== null && !approved.has(context.userId) && (chain.phases[holding]?.reviewers.some((row) => row.id === context.userId) ?? false);
    return {
      report_id: reportId,
      report_type: report.report_type,
      report_status: report.status,
      kind: IEP_REVIEW_KIND[report.report_type],
      status,
      version: narrative?.version ?? 0,
      blocked: status === IepNarrativeStatus.DRAFT && chain.fallback && sections.every((section) => section.done),
      sections,
      can_decide: mayDecide,
      review: { phases: IepReportNarrativeService.phases(chain, holding, approved), phase: holding },
    };
  }

  // The phases with who approved: all of those before the one that holds the narrative, those of the held one that did, none after it.
  private static phases(chain: ReviewChain, holding: number | null, approved: ReadonlySet<string>): ReviewPhaseResponse[] {
    return chain.phases.map((phase) => ({ position: phase.position, reviewers: phase.reviewers.map((row) => ({ ...row, approved: holding !== null && (phase.position < holding || (phase.position === holding && approved.has(row.id))) })) }));
  }

  private static async assertWriter(context: Context) {
    if (!context.canWrite) throw new ResponseError(403, AuthErrorMessage.ACCESS_DENIED);
  }

  // The narrative row is made the first time a card is written or marked.
  private static async ensure(tx: Tx, reportId: string) {
    const found = await tx.iepNarrative.findUnique({ where: { report_id: reportId }, select: { id: true, status: true, version: true } });
    return found ?? (await tx.iepNarrative.create({ data: { report_id: reportId }, select: { id: true, status: true, version: true } }));
  }

  // Writes the words of a card. A week keeps its words in the evidence, and the summary keeps them in its latest version, so the sheet and the copy for the family read them there.
  static async save(reportId: string, part: IepNarrativePart, request: IepNarrativeSaveRequest, principal: AuthPrincipal): Promise<IepReportNarrativeResponse> {
    const context = await IepReportNarrativeService.context(reportId, principal);
    await IepReportNarrativeService.assertWriter(context);
    const checked = IepReportNarrativeValidation.value(context.report.report_type, part, request.value);
    if (!checked.ok) throw new ResponseError(400, checked.message);
    await serializable(async (tx) => {
      const narrative = await IepReportNarrativeService.ensure(tx, reportId);
      if (!WRITABLE.includes(narrative.status)) throw new ResponseError(409, IepNarrativeErrorMessage.NOT_WAITING);
      const section = await tx.iepNarrativeSection.findUnique({ where: { narrative_id_part: { narrative_id: narrative.id, part } }, select: { id: true, version: true, done_at: true } });
      if ((section?.version ?? 1) !== request.expected_version) throw new ResponseError(409, IepErrorMessage.VERSION_CONFLICT);
      if (section?.done_at) throw new ResponseError(409, IepNarrativeErrorMessage.NOT_WAITING);
      const report = await reportCore(tx, reportId);
      await IepReportNarrativeService.write(tx, report, part, checked.data);
      const stored = WEEK_PARTS.has(part) ? undefined : (checked.data as Prisma.InputJsonValue);
      if (section) await tx.iepNarrativeSection.update({ where: { id: section.id }, data: { value: stored, version: { increment: 1 } } });
      else await tx.iepNarrativeSection.create({ data: { narrative_id: narrative.id, part, value: stored, version: 2 } });
      await tx.iepNarrative.update({ where: { id: narrative.id }, data: { version: { increment: 1 } } });
    });
    return IepReportNarrativeService.get(reportId, principal);
  }

  // Puts the words where the report reads them. Nothing here touches the entries of the evidence, so the report does not turn stale.
  private static async write(tx: Tx, report: Awaited<ReturnType<typeof reportCore>>, part: IepNarrativePart, data: unknown) {
    const latest = await tx.iepReportVersion.findUniqueOrThrow({ where: { id: report.versions[0]!.id }, select: { snapshot: true } });
    const snapshot = latest.snapshot as unknown as IepReportSnapshot;
    if (report.report_type === IepReportType.WEEKLY) {
      if (!report.plan_id) throw new ResponseError(409, IepNarrativeErrorMessage.PART_NOT_FOR_REPORT);
      const field = { [IepNarrativePart.STRENGTHS]: "strengths", [IepNarrativePart.CHALLENGES]: "challenges", [IepNarrativePart.SPECIAL_NOTE]: "special_note", [IepNarrativePart.HOME_SCHOOL_POINTS]: "home_school_points" }[part as "STRENGTHS"]!;
      const value = part === IepNarrativePart.SPECIAL_NOTE ? ((data as string) === "" ? null : data) : data;
      await tx.iepWeeklyEvidence.update({ where: { plan_id_week_starting: { plan_id: report.plan_id, week_starting: report.period_start } }, data: { [field]: value } });
      const notes = (snapshot.week_notes ?? []).map((row) => (row.week_starting === report.period_start.toISOString().slice(0, 10) ? { ...row, [field]: value } : row));
      await tx.iepReportVersion.update({ where: { id: report.versions[0]!.id }, data: { snapshot: { ...snapshot, week_notes: notes } as unknown as Prisma.InputJsonValue } });
      return;
    }
    const key = { [IepNarrativePart.NARRATIVE]: "narrative", [IepNarrativePart.RECOMMENDATIONS]: "recommendations", [IepNarrativePart.GOAL_NOTES]: "goal_notes" }[part as "NARRATIVE"]!;
    if (part === IepNarrativePart.GOAL_NOTES) {
      const known = new Set(snapshot.goals.map((goal) => goal.goal_id));
      if ((data as { goal_id: string }[]).some((note) => !known.has(note.goal_id))) throw new ResponseError(400, IepErrorMessage.REPORT_GOAL_NOTE_UNKNOWN);
    }
    await tx.iepReportVersion.update({ where: { id: report.versions[0]!.id }, data: { snapshot: { ...snapshot, [key]: data } as unknown as Prisma.InputJsonValue } });
  }

  // What a card must hold to be done.
  private static missing(type: IepReportType, part: IepNarrativePart, value: unknown): boolean {
    if (part === IepNarrativePart.STRENGTHS || part === IepNarrativePart.CHALLENGES) return (value as string).trim() === "";
    if (part === IepNarrativePart.HOME_SCHOOL_POINTS) return (value as string[]).length === 0;
    if (part === IepNarrativePart.NARRATIVE) return type !== IepReportType.MID_SEMESTER && (value as string).trim() === "";
    return false;
  }

  static async done(reportId: string, part: IepNarrativePart, expectedVersion: number, principal: AuthPrincipal): Promise<IepReportNarrativeResponse> {
    const context = await IepReportNarrativeService.context(reportId, principal);
    await IepReportNarrativeService.assertWriter(context);
    const type = context.report.report_type;
    if (!IEP_NARRATIVE_PARTS[type].includes(part)) throw new ResponseError(400, IepNarrativeErrorMessage.PART_NOT_FOR_REPORT);
    const current = await prismaClient.iepNarrative.findUnique({ where: { report_id: reportId }, select: { id: true, sections: { select: { part: true, value: true } } } });
    const values = await IepReportNarrativeService.values(context, current?.sections ?? []);
    if (IepReportNarrativeService.missing(type, part, values.get(part))) throw new ResponseError(409, IepNarrativeErrorMessage.NOT_READY);
    await serializable(async (tx) => {
      const narrative = await IepReportNarrativeService.ensure(tx, reportId);
      if (!WRITABLE.includes(narrative.status)) throw new ResponseError(409, IepNarrativeErrorMessage.NOT_WAITING);
      const section = await tx.iepNarrativeSection.findUnique({ where: { narrative_id_part: { narrative_id: narrative.id, part } }, select: { id: true, version: true, done_at: true } });
      if ((section?.version ?? 1) !== expectedVersion) throw new ResponseError(409, IepErrorMessage.VERSION_CONFLICT);
      // Marking a card that is done again sends the narrative once more, for when the reviewers were set meanwhile.
      if (section?.done_at) return;
      const stored = WEEK_PARTS.has(part) ? undefined : (values.get(part) as Prisma.InputJsonValue);
      if (section) await tx.iepNarrativeSection.update({ where: { id: section.id }, data: { done_at: new Date() } });
      else await tx.iepNarrativeSection.create({ data: { narrative_id: narrative.id, part, value: stored, version: 1, done_at: new Date() } });
    });
    await IepReportNarrativeService.submitWhenDone(reportId, context);
    return IepReportNarrativeService.get(reportId, principal);
  }

  // The weekly report goes to review as soon as its week is sent: its cards are the notes already written in the week, so each is marked done for the
  // writer. It stays as it is when it cannot be sent (no reviewers set, the week changed, the person may not write reports).
  static async sendWeekly(reportId: string, principal: AuthPrincipal): Promise<boolean> {
    try {
      // Nothing is marked while nobody could review it, so the cards are not left half done.
      if ((await IepReportNarrativeService.context(reportId, principal)).chain.fallback) return false;
      for (const part of IEP_NARRATIVE_PARTS[IepReportType.WEEKLY]) await IepReportNarrativeService.done(reportId, part, 1, principal);
      return true;
    } catch (error) {
      if (!(error instanceof ResponseError)) throw error;
      return false;
    }
  }

  // Once every card is done the narrative goes to the first phase. It does not when the report is not ready, and not when the unit has no reviewers for it.
  private static async submitWhenDone(reportId: string, context: Context) {
    const type = context.report.report_type;
    const narrative = await prismaClient.iepNarrative.findUnique({ where: { report_id: reportId }, select: { id: true, status: true, version: true, sections: { select: { part: true, done_at: true } } } });
    if (!narrative || !WRITABLE.includes(narrative.status)) return;
    const done = new Set(narrative.sections.filter((row) => row.done_at !== null).map((row) => row.part));
    if (IEP_NARRATIVE_PARTS[type].some((part) => !done.has(part))) return;
    if (context.chain.fallback) throw new ResponseError(409, IepNarrativeErrorMessage.NO_REVIEWERS);
    if (context.report.status !== IepReportStatus.GENERATED && context.report.status !== IepReportStatus.REVISION_REQUESTED) throw new ResponseError(409, IepNarrativeErrorMessage.NOT_SENDABLE);
    await IepCoverageService.assertReportReady(context.report);
    await serializable(async (tx) => {
      const report = await reportCore(tx, reportId);
      if ((await staleIds(tx, [report])).has(report.id)) throw new ResponseError(409, IepErrorMessage.REPORT_STALE);
      const fresh = await tx.iepNarrative.findUniqueOrThrow({ where: { id: narrative.id }, select: { status: true, version: true } });
      if (!WRITABLE.includes(fresh.status) || fresh.version !== narrative.version) throw new ResponseError(409, IepErrorMessage.VERSION_CONFLICT);
      await tx.iepNarrative.update({ where: { id: narrative.id }, data: { status: IepNarrativeStatus.EDITOR_REVIEW, review_phase: 0, version: { increment: 1 } } });
      await tx.iepNarrativeApproval.deleteMany({ where: { narrative_id: narrative.id } });
      await tx.iepNarrativeReview.create({ data: { narrative_id: narrative.id, decision: IepNarrativeDecision.SUBMITTED, narrative_version: fresh.version + 1, actor_id: context.userId } });
      await tx.iepReport.update({ where: { id: reportId }, data: { status: IepReportStatus.EDITOR_REVIEW, version: { increment: 1 } } });
      // Sending the report of the last week of a plan closes it: its goals are not changed any more.
      if (report.plan_id && report.plan && report.period_end.getTime() >= report.plan.period_end.getTime()) await tx.iepPlan.updateMany({ where: { id: report.plan_id, closed_at: null }, data: { closed_at: new Date(), version: { increment: 1 } } });
    });
  }

  // Opens a card again. While the narrative is with the reviewers the writer pulls it back: it is a draft again with no approvals.
  static async reopen(reportId: string, part: IepNarrativePart, principal: AuthPrincipal): Promise<IepReportNarrativeResponse> {
    const context = await IepReportNarrativeService.context(reportId, principal);
    await IepReportNarrativeService.assertWriter(context);
    if (!IEP_NARRATIVE_PARTS[context.report.report_type].includes(part)) throw new ResponseError(400, IepNarrativeErrorMessage.PART_NOT_FOR_REPORT);
    await serializable(async (tx) => {
      const narrative = await tx.iepNarrative.findUnique({ where: { report_id: reportId }, select: { id: true, status: true } });
      if (!narrative) throw new ResponseError(409, IepNarrativeErrorMessage.NOT_WAITING);
      const pulling = narrative.status === IepNarrativeStatus.EDITOR_REVIEW;
      if (!pulling && !WRITABLE.includes(narrative.status)) throw new ResponseError(409, IepNarrativeErrorMessage.NOT_WAITING);
      await tx.iepNarrativeSection.updateMany({ where: { narrative_id: narrative.id, part }, data: { done_at: null, version: { increment: 1 } } });
      if (!pulling) return;
      await tx.iepNarrative.update({ where: { id: narrative.id }, data: { status: IepNarrativeStatus.DRAFT, review_phase: 0, version: { increment: 1 } } });
      await tx.iepNarrativeApproval.deleteMany({ where: { narrative_id: narrative.id } });
      await tx.iepReport.update({ where: { id: reportId }, data: { status: IepReportStatus.GENERATED, version: { increment: 1 } } });
    });
    return IepReportNarrativeService.get(reportId, principal);
  }

  // A reviewer of the phase that holds the narrative approves it or sends it back. A phase passes once all its reviewers approved; the last phase approves the report.
  static async decide(reportId: string, request: IepNarrativeDecisionRequest, principal: AuthPrincipal): Promise<IepReportNarrativeResponse> {
    const context = await IepReportNarrativeService.context(reportId, principal);
    const { report, chain } = context;
    const narrative = await prismaClient.iepNarrative.findUnique({ where: { report_id: reportId }, select: { id: true, status: true, version: true, review_phase: true } });
    if (!narrative) throw new ResponseError(404, IepErrorMessage.REPORT_NOT_FOUND);
    if (narrative.version !== request.expected_version) throw new ResponseError(409, IepErrorMessage.VERSION_CONFLICT);
    if (narrative.status !== IepNarrativeStatus.EDITOR_REVIEW) throw new ResponseError(409, IepNarrativeErrorMessage.NOT_WAITING);
    if (chain.fallback) throw new ResponseError(409, IepNarrativeErrorMessage.NO_REVIEWERS);
    const phase = ReviewChainService.current(chain, narrative.review_phase);
    if (!chain.phases[phase]?.reviewers.some((row) => row.id === principal.user.id)) throw new ResponseError(403, phase === 0 ? AuthErrorMessage.ACCESS_DENIED : IepNarrativeErrorMessage.NOT_YOUR_PHASE);
    const approve = request.command === IepReviewCommand.APPROVE;
    const before = new Set((await prismaClient.iepNarrativeApproval.findMany({ where: { narrative_id: narrative.id, phase }, select: { user_id: true } })).map((row) => row.user_id));
    if (approve && before.has(principal.user.id)) throw new ResponseError(409, IepNarrativeErrorMessage.ALREADY_APPROVED);
    const complete = approve && ReviewChainService.pending(chain, phase, new Set([...before, principal.user.id])) === 0;
    const last = phase === ReviewChainService.count(chain) - 1;
    const final = complete && last;
    if (approve) await IepCoverageService.assertReportReady(report);
    await serializable(async (tx) => {
      const core = await reportCore(tx, reportId);
      const fresh = await tx.iepNarrative.findUniqueOrThrow({ where: { id: narrative.id }, select: { status: true, version: true } });
      if (fresh.status !== IepNarrativeStatus.EDITOR_REVIEW || fresh.version !== narrative.version) throw new ResponseError(409, IepErrorMessage.VERSION_CONFLICT);
      // A report whose evidence changed cannot be approved, but a revision can still be asked.
      if (approve && (await staleIds(tx, [core])).has(core.id)) throw new ResponseError(409, IepErrorMessage.REPORT_STALE);
      const waiting = approve && !complete;
      const passing = complete && !last;
      const status = waiting || passing ? IepNarrativeStatus.EDITOR_REVIEW : approve ? IepNarrativeStatus.APPROVED : IepNarrativeStatus.REVISION_REQUESTED;
      await tx.iepNarrative.update({ where: { id: narrative.id }, data: { status, review_phase: waiting ? phase : passing ? phase + 1 : 0, version: { increment: 1 } } });
      if (approve) await tx.iepNarrativeApproval.create({ data: { narrative_id: narrative.id, phase, user_id: principal.user.id } });
      else {
        await tx.iepNarrativeApproval.deleteMany({ where: { narrative_id: narrative.id } });
        await tx.iepNarrativeSection.updateMany({ where: { narrative_id: narrative.id }, data: { done_at: null } });
      }
      await tx.iepNarrativeReview.create({
        data: { narrative_id: narrative.id, decision: approve ? IepNarrativeDecision.APPROVED : IepNarrativeDecision.REVISION_REQUESTED, phase, comment: request.comment, narrative_version: narrative.version + 1, actor_id: principal.user.id },
      });
      const delivery = !isDeliveredBySchedule(core.report_type) ? {} : final ? IepReportDeliveryService.scheduled(core.period_end) : !approve ? IepReportDeliveryService.cleared() : {};
      const reportStatus = final ? IepReportStatus.APPROVED : approve ? IepReportStatus.EDITOR_REVIEW : IepReportStatus.REVISION_REQUESTED;
      await tx.iepReport.update({ where: { id: reportId }, data: { status: reportStatus, version: { increment: 1 }, ...delivery } });
      // A revision on a weekly report opens its week again, so the teacher can write right away.
      if (!approve && core.report_type === IepReportType.WEEKLY && core.plan_id) await IepReportReviewService.reopenWeek(tx, core.plan_id, core.period_start, request.comment.slice(0, LIMITS.IEP_REPORT_COMMENT_MAX), principal);
    });
    // An approved weekly report counts toward the monthly, mid semester and semester ones, which follow it.
    if (final && report.report_type === IepReportType.WEEKLY) {
      try {
        await IepReportAutomationService.syncStudent(report.student_id);
      } catch (error) {
        logger.error("Summary reports failed", { student_id: report.student_id, error: String(error) });
      }
    }
    return IepReportNarrativeService.get(reportId, principal);
  }

  static async reviews(reportId: string, principal: AuthPrincipal): Promise<IepNarrativeReviewResponse[]> {
    await IepReportNarrativeService.context(reportId, principal);
    const narrative = await prismaClient.iepNarrative.findUnique({ where: { report_id: reportId }, select: { id: true } });
    if (!narrative) return [];
    const rows = await prismaClient.iepNarrativeReview.findMany({ where: { narrative_id: narrative.id }, orderBy: { created_at: "desc" }, select: { decision: true, comment: true, phase: true, created_at: true, actor: { select: { full_name: true, email: true } } } });
    return rows.map((row) => ({ decision: row.decision, comment: row.comment, phase: row.phase, actor_name: row.actor.full_name ?? row.actor.email, created_at: row.created_at.toISOString() }));
  }
}
