import type { Context } from "hono";
import { IepEvidenceService } from "../service/iep-evidence-service";
import { IepReportReviewService } from "../service/iep-report-review-service";
import { IepReportPublicationService } from "../service/iep-report-publication-service";
import { IepReportService } from "../service/iep-report-service";
import { IepSummaryService } from "../service/iep-summary-service";
import { IepService } from "../service/iep-service";
import type { AuthVariables } from "../type/hono-context";
import { IepEvidenceValidation } from "../validation/iep-evidence-validation";
import { IepReportValidation } from "../validation/iep-report-validation";
import { IepReviewStage } from "../constants/iep";
import { IepValidation } from "../validation/iep-validation";
import { Validation } from "../validation/validation";
import { IepCoverageService } from "../service/iep-coverage-service";
import { IepNoteService } from "../service/iep-note-service";
import { IepProgressService } from "../service/iep-progress-service";

type Ctx = Context<{ Variables: AuthVariables }>;

const body = async (c: Ctx) => c.req.json().catch(() => null);

export class IepController {
  static async list(c: Ctx) {
    const query = Validation.validate(IepValidation.LIST_QUERY, c.req.query());
    return c.json({ data: await IepService.list(query, c.get("principal")) });
  }

  static async get(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    return c.json({ data: await IepService.get(params.id, c.get("principal")) });
  }

  static async plans(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    return c.json({ data: await IepService.plans(params.id, c.get("principal")) });
  }

  static async getPlan(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    return c.json({ data: await IepService.getPlan(params.id, c.get("principal")) });
  }

  static async createPlan(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    const request = Validation.validate(IepValidation.PLAN, await body(c));
    return c.json({ data: await IepService.createPlan(params.id, request, c.get("principal")) }, 201);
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

  static async deletePlan(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    const query = Validation.validate(IepValidation.DELETE_PLAN_QUERY, c.req.query());
    return c.json({ data: await IepService.deletePlan(params.id, query, c.get("principal")) });
  }

  static async reopenGoal(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    const request = Validation.validate(IepValidation.REOPEN, await body(c));
    return c.json({ data: await IepService.reopenGoal(params.id, request, c.get("principal")) });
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

  static async reopenEvidence(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    const request = Validation.validate(IepEvidenceValidation.REOPEN, await body(c));
    return c.json({ data: await IepEvidenceService.reopen(params.id, request, c.get("principal")) });
  }

  static async progress(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    return c.json({ data: await IepProgressService.get(params.id, c.get("principal")) });
  }

  static async deleteReport(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    return c.json({ data: await IepReportService.delete(params.id, c.get("principal")) });
  }

  static async reportCoverage(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    return c.json({ data: await IepCoverageService.get(params.id, c.get("principal")) });
  }

  static async allowIncomplete(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    const request = Validation.validate(IepReportValidation.ALLOW, await body(c));
    return c.json({ data: await IepCoverageService.allow(params.id, request, c.get("principal")) });
  }

  static async revokeIncomplete(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    return c.json({ data: await IepCoverageService.revoke(params.id, c.get("principal")) });
  }

  static async reports(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    const query = Validation.validate(IepReportValidation.LIST_QUERY, c.req.query());
    return c.json({ data: await IepReportService.list(params.id, query, c.get("principal")) });
  }

  static async generateReport(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    const request = Validation.validate(IepReportValidation.GENERATE, await body(c));
    return c.json({ data: await IepReportService.generate(params.id, request, c.get("principal")) });
  }

  static async generateSummary(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    const request = Validation.validate(IepReportValidation.SUMMARY, await body(c));
    return c.json({ data: await IepSummaryService.generate(params.id, request, c.get("principal")) });
  }

  static async report(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    return c.json({ data: await IepReportService.get(params.id, c.get("principal")) });
  }

  static async submitReport(c: Ctx) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    const request = Validation.validate(IepReportValidation.SUBMIT, await body(c));
    return c.json({ data: await IepReportService.submit(params.id, request, c.get("principal")) });
  }

  static async decideReport(c: Ctx, stage: IepReviewStage) {
    const params = Validation.validate(IepValidation.PARAMS, c.req.param());
    const request = Validation.validate(IepReportValidation.DECISION, await body(c));
    return c.json({ data: await IepReportReviewService.decide(params.id, stage, request, c.get("principal")) });
  }

  static async reportQueue(c: Ctx) {
    const query = Validation.validate(IepReportValidation.QUEUE_QUERY, c.req.query());
    return c.json({ data: await IepReportReviewService.queue(query, c.get("principal")) });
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
