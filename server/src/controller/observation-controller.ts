import type { Context } from "hono";
import { FedcObservationService } from "../service/fedc-observation-service";
import { ObservationAuditService } from "../service/observation-audit-service";
import { ObservationAssignmentService } from "../service/observation-assignment-service";
import { ObservationSummaryService } from "../service/observation-summary-service";
import { AuditSummaryService } from "../service/audit-summary-service";
import { ObservationDefinitionService } from "../service/observation-definition-service";
import type { AuthVariables } from "../type/hono-context";
import { ObservationValidation } from "../validation/observation-validation";
import { Validation } from "../validation/validation";

type Ctx = Context<{ Variables: AuthVariables }>;

const body = async (c: Ctx) => c.req.json().catch(() => null);

export class ObservationController {
  static async summary(c: Ctx) {
    Validation.validate(ObservationValidation.SUMMARY_QUERY, c.req.query());
    return c.json({ data: await ObservationSummaryService.summary(c.get("principal")) });
  }

  static async auditSummary(c: Ctx) {
    return c.json({ data: await AuditSummaryService.summary(c.get("principal")) });
  }

  static async listDefinitions(c: Ctx) {
    return c.json({ data: await ObservationDefinitionService.list(c.get("principal")) });
  }

  static async createDefinition(c: Ctx) {
    const request = Validation.validate(ObservationValidation.DEFINITION, await body(c));
    return c.json({ data: await ObservationDefinitionService.create(request, c.get("principal")) }, 201);
  }

  static async updateDefinition(c: Ctx) {
    const params = Validation.validate(ObservationValidation.PARAMS, c.req.param());
    const request = Validation.validate(ObservationValidation.DEFINITION_CHANGE, await body(c));
    return c.json({ data: await ObservationDefinitionService.update(params.id, request) });
  }

  static async publishDefinition(c: Ctx) {
    const params = Validation.validate(ObservationValidation.PARAMS, c.req.param());
    return c.json({ data: await ObservationDefinitionService.publish(params.id) });
  }

  static async assign(c: Ctx) {
    const request = Validation.validate(ObservationValidation.ASSIGN, await body(c));
    return c.json({ data: await ObservationAssignmentService.assign(request, c.get("principal")) }, 201);
  }

  static async list(c: Ctx) {
    const query = Validation.validate(ObservationValidation.LIST_QUERY, c.req.query());
    return c.json({ data: await ObservationAssignmentService.list(query, c.get("principal")) });
  }

  static async get(c: Ctx) {
    const params = Validation.validate(ObservationValidation.PARAMS, c.req.param());
    return c.json({ data: await ObservationAssignmentService.get(params.id, c.get("principal")) });
  }

  static async cancel(c: Ctx) {
    const params = Validation.validate(ObservationValidation.PARAMS, c.req.param());
    const request = Validation.validate(ObservationValidation.CANCEL, await body(c));
    return c.json({ data: await ObservationAssignmentService.cancel(params.id, request, c.get("principal")) });
  }

  static async saveDraft(c: Ctx) {
    const params = Validation.validate(ObservationValidation.PARAMS, c.req.param());
    const request = Validation.validate(ObservationValidation.ANSWERS, await body(c));
    return c.json({ data: await FedcObservationService.saveDraft(params.id, request, c.get("principal")) });
  }

  static async complete(c: Ctx) {
    const params = Validation.validate(ObservationValidation.PARAMS, c.req.param());
    const request = Validation.validate(ObservationValidation.ANSWERS, await body(c));
    return c.json({ data: await FedcObservationService.complete(params.id, request, c.get("principal")) });
  }

  static async supportTeachers(c: Ctx) {
    const params = Validation.validate(ObservationValidation.PARAMS, c.req.param());
    return c.json({ data: await ObservationAssignmentService.supportTeachers(params.id, c.get("principal")) });
  }

  static async audit(c: Ctx) {
    const query = Validation.validate(ObservationValidation.AUDIT_QUERY, c.req.query());
    return c.json({ data: await ObservationAuditService.list(query, c.get("principal")) });
  }

  static async history(c: Ctx) {
    const params = Validation.validate(ObservationValidation.PARAMS, c.req.param());
    return c.json({ data: await ObservationAssignmentService.history(params.id, c.get("principal")) });
  }
}
