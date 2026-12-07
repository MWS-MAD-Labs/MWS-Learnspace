import type { Context } from "hono";
import { IepEvidenceService } from "../service/iep-evidence-service";
import { IepReportReviewService } from "../service/iep-report-review-service";
import { IepReportPublicationService } from "../service/iep-report-publication-service";
import { IepReportDeliveryService } from "../service/iep-report-delivery-service";
import { IepReportService } from "../service/iep-report-service";
import { IepService } from "../service/iep-service";
import { IepWeekReviewService } from "../service/iep-week-review-service";
import { IepWeekSubmitService } from "../service/iep-week-submit-service";
import { IepWeekNarrativeService } from "../service/iep-week-narrative-service";
import { IepScoreService } from "../service/iep-score-service";
import { IepWeekService } from "../service/iep-week-service";
import { IepWeekPlanService } from "../service/iep-week-plan-service";
import { IepWorkService } from "../service/iep-work-service";
import { IepAttachmentService } from "../service/iep-attachment-service";
import { IepWeekPhotoService } from "../service/iep-week-photo-service";
import { IepWeekPhotoValidation } from "../validation/iep-week-photo-validation";
import { IepAttachmentValidation } from "../validation/iep-attachment-validation";
import { IepErrorMessage } from "../constants/iep";
import { ResponseError } from "../error/response-error";
import { IepWeekValidation } from "../validation/iep-week-validation";
import type { AuthVariables } from "../type/hono-context";
import { IepEvidenceValidation } from "../validation/iep-evidence-validation";
import { IepReportValidation } from "../validation/iep-report-validation";
import { IepBoardValidation, IepValidation } from "../validation/iep-validation";
import { IepOverviewService } from "../service/iep-overview-service";
import { IepPlanBoardService } from "../service/iep-plan-board-service";
import { Validation } from "../validation/validation";
import { IepCoverageService } from "../service/iep-coverage-service";
import { IepNoteService } from "../service/iep-note-service";
import { IepProgressService } from "../service/iep-progress-service";
import { guardianPdfResponse } from "../service/guardian-report-pdf-service";

type Ctx = Context<{ Variables: AuthVariables }>;

const body = async (c: Ctx) => c.req.json().catch(() => null);

export class IepController {
  static async list(c: Ctx) {
    const query = Validation.validate(IepValidation.LIST_QUERY, c.req.query());
    return c.json({ data: await IepService.list(query, c.get("principal")) });
  }

  static async get(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    const query = Validation.validate(IepValidation.WEEK_QUERY, c.req.query());
    return c.json({ data: await IepService.get(params.id, c.get("principal"), query.week) });
  }

  static async uploadAttachment(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    const { file, ...fields } = await c.req.parseBody().catch(() => ({}) as Record<string, string | File>);
    const request = Validation.validate(IepAttachmentValidation.UPLOAD, fields);
    if (!(file instanceof File)) throw new ResponseError(400, IepErrorMessage.ATTACHMENT_NO_FILE);
    return c.json({ data: await IepAttachmentService.upload(params.id, request, file, c.get("principal")) }, 201);
  }

  static async weekPhotos(c: Ctx) {
    const query = Validation.validate(IepWeekPhotoValidation.QUERY, c.req.query());
    return c.json({ data: await IepWeekPhotoService.list(query.week_starting, c.get("principal")) });
  }

  static async uploadWeekPhoto(c: Ctx) {
    const body = await c.req.parseBody({ all: true }).catch(() => ({}) as Record<string, string | string[] | File>);
    const { file, student_ids, ...fields } = body;
    const request = Validation.validate(IepWeekPhotoValidation.UPLOAD, { ...fields, student_ids: student_ids === undefined ? [] : Array.isArray(student_ids) ? student_ids : [student_ids] });
    if (!(file instanceof File)) throw new ResponseError(400, IepErrorMessage.ATTACHMENT_NO_FILE);
    return c.json({ data: await IepWeekPhotoService.upload(request, file, c.get("principal")) }, 201);
  }

  static async retagWeekPhoto(c: Ctx) {
    const request = Validation.validate(IepWeekPhotoValidation.STUDENTS, await c.req.json().catch(() => ({})));
    return c.json({ data: await IepWeekPhotoService.retag(request, c.get("principal")) });
  }

  static async removeWeekPhoto(c: Ctx) {
    const query = Validation.validate(IepWeekPhotoValidation.REMOVE, c.req.query());
    return c.json({ data: await IepWeekPhotoService.remove(query, c.get("principal")) });
  }

  // The file goes out as a download only, never to be shown in a page, and is not kept by any cache.
  static async downloadAttachment(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    const file = await IepAttachmentService.download(params.id, c.get("principal"));
    const name = encodeURIComponent(file.name);
    return c.body(file.bytes as Uint8Array<ArrayBuffer>, 200, {
      "Content-Type": file.contentType,
      "Content-Disposition": `attachment; filename*=UTF-8''${name}`,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    });
  }

  static async removeAttachment(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    return c.json({ data: await IepAttachmentService.remove(params.id, c.get("principal")) });
  }

  static async work(c: Ctx) {
    return c.json({ data: await IepWorkService.mine(c.get("principal")) });
  }

  static async weeks(c: Ctx) {
    const query = Validation.validate(IepWeekValidation.LIST_QUERY, c.req.query());
    return c.json({ data: await IepWeekService.list(query) });
  }

  static async updateWeek(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    const request = Validation.validate(IepWeekValidation.UPDATE, await body(c));
    return c.json({ data: await IepWeekService.update(params.id, request, c.get("principal")) });
  }

  static async plans(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    return c.json({ data: await IepService.plans(params.id, c.get("principal")) });
  }

  static async getPlan(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    const query = Validation.validate(IepValidation.WEEK_QUERY, c.req.query());
    return c.json({ data: await IepService.getPlan(params.id, c.get("principal"), query.week) });
  }

  static async reportPeriods(c: Ctx) {
    const query = Validation.validate(IepReportValidation.PERIODS_QUERY, c.req.query());
    return c.json({ data: await IepReportReviewService.periods(query.report_type, c.get("principal")) });
  }

  static async overview(c: Ctx) {
    const query = Validation.validate(IepBoardValidation.OVERVIEW_QUERY, c.req.query());
    return c.json({ data: await IepOverviewService.get(query, c.get("principal")) });
  }

  static async planBoard(c: Ctx) {
    const query = Validation.validate(IepBoardValidation.BOARD_QUERY, c.req.query());
    return c.json({ data: await IepPlanBoardService.get(query, c.get("principal")) });
  }

  static async applyPlanBoard(c: Ctx) {
    const request = Validation.validate(IepBoardValidation.BOARD_GOALS, await body(c));
    return c.json({ data: await IepPlanBoardService.apply(request, c.get("principal")) }, 201);
  }

  static async editPlanBoardGroup(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    const request = Validation.validate(IepBoardValidation.BOARD_GROUP, await body(c));
    return c.json({ data: await IepPlanBoardService.editGroup(params.id, request, c.get("principal")) });
  }

  static async addGoals(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    const request = Validation.validate(IepValidation.GOALS_BATCH, await body(c));
    return c.json({ data: await IepService.addGoals(params.id, request.goals, c.get("principal")) }, 201);
  }

  static async addGoal(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    const request = Validation.validate(IepValidation.GOAL, await body(c));
    return c.json({ data: await IepService.addGoal(params.id, request, c.get("principal")) }, 201);
  }

  static async reviseGoal(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    const request = Validation.validate(IepValidation.GOAL_VERSION, await body(c));
    return c.json({ data: await IepService.reviseGoal(params.id, request, c.get("principal")) });
  }

  static async deleteGoal(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    const query = Validation.validate(IepValidation.DELETE_GOAL_QUERY, c.req.query());
    return c.json({ data: await IepService.deleteGoal(params.id, query, c.get("principal")) });
  }

  static async addNote(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    const request = Validation.validate(IepValidation.NOTE, await body(c));
    return c.json({ data: await IepNoteService.add(params.id, request, c.get("principal")) }, 201);
  }

  static async resolveNote(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    return c.json({ data: await IepNoteService.resolve(params.id, c.get("principal")) });
  }

  static async withdrawNote(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    return c.json({ data: await IepNoteService.withdraw(params.id, c.get("principal")) });
  }

  static async queueCounts(c: Ctx) {
    return c.json({ data: await IepService.queueCounts(c.get("principal")) });
  }

  static async reopenGoal(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    const request = Validation.validate(IepValidation.REOPEN, await body(c));
    return c.json({ data: await IepService.reopenGoal(params.id, request, c.get("principal")) });
  }

  static async weekPlans(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    return c.json({ data: await IepWeekPlanService.list(params.id, c.get("principal")) });
  }

  static async submitWeekPlan(c: Ctx) {
    const params = Validation.validate(IepValidation.WEEK_PARAMS, c.req.param());
    return c.json({ data: await IepWeekPlanService.submit(params.id, params.week, c.get("principal")) });
  }

  static async decideWeekPlan(c: Ctx) {
    const params = Validation.validate(IepValidation.WEEK_PARAMS, c.req.param());
    const request = Validation.validate(IepValidation.WEEK_DECISION, await body(c));
    return c.json({ data: await IepWeekPlanService.decide(params.id, params.week, request, c.get("principal")) });
  }

  static async scoreBoard(c: Ctx) {
    const query = Validation.validate(IepEvidenceValidation.SCORES_QUERY, c.req.query());
    return c.json({ data: await IepScoreService.board(query.week_starting, c.get("principal")) });
  }

  static async submitWeekPlans(c: Ctx) {
    const request = Validation.validate(IepEvidenceValidation.SCORES_QUERY, await body(c));
    return c.json({ data: await IepWeekPlanService.submitAll(request.week_starting, c.get("principal")) });
  }

  static async approveWeekPlans(c: Ctx) {
    const request = Validation.validate(IepEvidenceValidation.SCORES_QUERY, await body(c));
    return c.json({ data: await IepWeekPlanService.approveAll(request.week_starting, c.get("principal")) });
  }

  static async weekSubmitStatus(c: Ctx) {
    const query = Validation.validate(IepEvidenceValidation.SCORES_QUERY, c.req.query());
    return c.json({ data: await IepWeekSubmitService.get(query.week_starting, c.get("principal")) });
  }

  static async weekReviewStatus(c: Ctx) {
    const query = Validation.validate(IepEvidenceValidation.SCORES_QUERY, c.req.query());
    return c.json({ data: await IepWeekSubmitService.review(query.week_starting, c.get("principal")) });
  }

  static async decideWeekReview(c: Ctx) {
    const request = Validation.validate(IepEvidenceValidation.REVIEW_DECISION, await body(c));
    return c.json({ data: await IepWeekReviewService.decide(request, c.get("principal")) });
  }

  static async submitWeek(c: Ctx) {
    const query = Validation.validate(IepEvidenceValidation.SCORES_QUERY, await body(c));
    return c.json({ data: await IepWeekSubmitService.submit(query.week_starting, c.get("principal")) });
  }

  static async weekNarrative(c: Ctx) {
    const query = Validation.validate(IepEvidenceValidation.SCORES_QUERY, c.req.query());
    return c.json({ data: await IepWeekNarrativeService.get(query.week_starting, c.get("principal")) });
  }

  static async saveWeekNarrative(c: Ctx) {
    const request = Validation.validate(IepEvidenceValidation.NARRATIVE, await body(c));
    return c.json({ data: await IepWeekNarrativeService.save(request, c.get("principal")) });
  }

  static async saveScores(c: Ctx) {
    const request = Validation.validate(IepEvidenceValidation.SCORES, await body(c));
    return c.json({ data: await IepScoreService.save(request, c.get("principal")) });
  }

  static async setReadiness(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    const request = Validation.validate(IepValidation.READINESS, await body(c));
    return c.json({ data: await IepService.setReadiness(params.id, request, c.get("principal")) });
  }

  static async evidenceWeeks(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    return c.json({ data: await IepEvidenceService.weeks(params.id, c.get("principal")) });
  }

  static async evidence(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    const query = Validation.validate(IepEvidenceValidation.WEEK_QUERY, c.req.query());
    return c.json({ data: await IepEvidenceService.get(params.id, query, c.get("principal")) });
  }

  static async saveEvidence(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    const request = Validation.validate(IepEvidenceValidation.SAVE, await body(c));
    return c.json({ data: await IepEvidenceService.save(params.id, request, c.get("principal")) });
  }

  static async submitEvidence(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    const request = Validation.validate(IepEvidenceValidation.SUBMIT, await body(c));
    return c.json({ data: await IepEvidenceService.submit(params.id, request, c.get("principal")) });
  }

  static async discardEvidence(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    const query = Validation.validate(IepEvidenceValidation.DISCARD_QUERY, c.req.query());
    return c.json({ data: await IepEvidenceService.discard(params.id, query, c.get("principal")) });
  }

  static async evidenceVersions(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    const query = Validation.validate(IepEvidenceValidation.WEEK_QUERY, c.req.query());
    return c.json({ data: await IepEvidenceService.versions(params.id, query, c.get("principal")) });
  }

  static async evidenceVersion(c: Ctx) {
    const params = Validation.validate(IepEvidenceValidation.VERSION_PARAMS, c.req.param());
    const query = Validation.validate(IepEvidenceValidation.WEEK_QUERY, c.req.query());
    return c.json({ data: await IepEvidenceService.version(params.id, params.number, query, c.get("principal")) });
  }

  static async restoreEvidence(c: Ctx) {
    const params = Validation.validate(IepEvidenceValidation.VERSION_PARAMS, c.req.param());
    const request = Validation.validate(IepEvidenceValidation.RESTORE, await body(c));
    return c.json({ data: await IepEvidenceService.restore(params.id, params.number, request, c.get("principal")) });
  }

  static async reopenEvidence(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    const request = Validation.validate(IepEvidenceValidation.REOPEN, await body(c));
    return c.json({ data: await IepEvidenceService.reopen(params.id, request, c.get("principal")) });
  }

  static async progress(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    return c.json({ data: await IepProgressService.get(params.id, c.get("principal")) });
  }

  static async studentProgress(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    return c.json({ data: await IepProgressService.forStudent(params.id, c.get("principal")) });
  }

  static async deleteReport(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    return c.json({ data: await IepReportService.delete(params.id, c.get("principal")) });
  }

  static async reportCoverage(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    return c.json({ data: await IepCoverageService.get(params.id, c.get("principal")) });
  }

  static async reports(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    const query = Validation.validate(IepReportValidation.LIST_QUERY, c.req.query());
    return c.json({ data: await IepReportService.list(params.id, query, c.get("principal")) });
  }

  static async report(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    return c.json({ data: await IepReportService.get(params.id, c.get("principal")) });
  }

  static async reportQueue(c: Ctx) {
    const query = Validation.validate(IepReportValidation.QUEUE_QUERY, c.req.query());
    return c.json({ data: await IepReportReviewService.queue(query, c.get("principal")) });
  }

  static async setReportDelivery(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    const request = Validation.validate(IepReportValidation.DELIVERY, await body(c));
    return c.json({ data: await IepReportDeliveryService.set(params.id, request, c.get("principal")) });
  }

  static async resendNotices(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    return c.json({ data: await IepReportPublicationService.resendNotices(params.id, c.get("principal")) });
  }

  static async guardianPreview(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    return c.json({ data: await IepReportPublicationService.preview(params.id, c.get("principal")) });
  }

  static async guardianPreviewPdf(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    const file = await guardianPdfResponse(await IepReportPublicationService.preview(params.id, c.get("principal")));
    return c.body(file.bytes as Uint8Array<ArrayBuffer>, 200, file.headers);
  }

  static async publishReport(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    const request = Validation.validate(IepReportValidation.PUBLISH, await body(c));
    return c.json({ data: await IepReportPublicationService.publish(params.id, request, c.get("principal")) });
  }

  static async reportPublications(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    return c.json({ data: await IepReportPublicationService.list(params.id, c.get("principal")) });
  }
}
