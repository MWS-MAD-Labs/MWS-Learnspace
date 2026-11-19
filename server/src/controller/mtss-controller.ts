import type { Context } from "hono";
import { MtssCaseService } from "../service/mtss-case-service";
import { MtssDecisionService } from "../service/mtss-decision-service";
import { MtssFocusAreaService } from "../service/mtss-focus-area-service";
import { MtssGoalTemplateService } from "../service/mtss-goal-template-service";
import { MtssInterventionService } from "../service/mtss-intervention-service";
import { MtssStrategyService } from "../service/mtss-strategy-service";
import type { AuthVariables } from "../type/hono-context";
import { MtssValidation } from "../validation/mtss-validation";
import { Validation } from "../validation/validation";

type Ctx = Context<{ Variables: AuthVariables }>;

const body = async (c: Ctx) => c.req.json().catch(() => null);

export class MtssController {
  static async strategies(c: Ctx) {
    const query = Validation.validate(MtssValidation.STRATEGY_QUERY, c.req.query());
    return c.json({ data: await MtssStrategyService.list(query, c.get("principal")) });
  }

  static async strategy(c: Ctx) {
    const params = Validation.validate(MtssValidation.PARAMS, c.req.param());
    return c.json({ data: await MtssStrategyService.get(params.id) });
  }

  static async createStrategy(c: Ctx) {
    const request = Validation.validate(MtssValidation.STRATEGY, await body(c));
    return c.json({ data: await MtssStrategyService.create(request, c.get("principal")) }, 201);
  }

  static async updateStrategy(c: Ctx) {
    const params = Validation.validate(MtssValidation.PARAMS, c.req.param());
    const request = Validation.validate(MtssValidation.STRATEGY_UPDATE, await body(c));
    return c.json({ data: await MtssStrategyService.update(params.id, request, c.get("principal")) });
  }

  static async setStrategyActive(c: Ctx) {
    const params = Validation.validate(MtssValidation.PARAMS, c.req.param());
    const request = Validation.validate(MtssValidation.STRATEGY_ACTIVE, await body(c));
    return c.json({ data: await MtssStrategyService.setActive(params.id, request, c.get("principal")) });
  }

  static async focusAreas(c: Ctx) {
    const query = Validation.validate(MtssValidation.FOCUS_AREA_QUERY, c.req.query());
    return c.json({ data: await MtssFocusAreaService.list(query, c.get("principal")) });
  }

  static async focusArea(c: Ctx) {
    const params = Validation.validate(MtssValidation.PARAMS, c.req.param());
    return c.json({ data: await MtssFocusAreaService.get(params.id) });
  }

  static async createFocusArea(c: Ctx) {
    const request = Validation.validate(MtssValidation.FOCUS_AREA, await body(c));
    return c.json({ data: await MtssFocusAreaService.create(request, c.get("principal")) }, 201);
  }

  static async updateFocusArea(c: Ctx) {
    const params = Validation.validate(MtssValidation.PARAMS, c.req.param());
    const request = Validation.validate(MtssValidation.FOCUS_AREA_UPDATE, await body(c));
    return c.json({ data: await MtssFocusAreaService.update(params.id, request, c.get("principal")) });
  }

  static async setFocusAreaActive(c: Ctx) {
    const params = Validation.validate(MtssValidation.PARAMS, c.req.param());
    const request = Validation.validate(MtssValidation.FOCUS_AREA_ACTIVE, await body(c));
    return c.json({ data: await MtssFocusAreaService.setActive(params.id, request, c.get("principal")) });
  }

  static async focusAreaOptions(c: Ctx) {
    return c.json({ data: await MtssFocusAreaService.options() });
  }

  static async allowedFocusAreas(c: Ctx) {
    const query = Validation.validate(MtssValidation.ALLOWED_QUERY, c.req.query());
    return c.json({ data: await MtssFocusAreaService.allowedFor(query, c.get("principal")) });
  }

  static async goalTemplates(c: Ctx) {
    const query = Validation.validate(MtssValidation.GOAL_TEMPLATE_QUERY, c.req.query());
    return c.json({ data: await MtssGoalTemplateService.list(query, c.get("principal")) });
  }

  static async goalTemplate(c: Ctx) {
    const params = Validation.validate(MtssValidation.PARAMS, c.req.param());
    return c.json({ data: await MtssGoalTemplateService.get(params.id) });
  }

  static async createGoalTemplate(c: Ctx) {
    const request = Validation.validate(MtssValidation.GOAL_TEMPLATE, await body(c));
    return c.json({ data: await MtssGoalTemplateService.create(request, c.get("principal")) }, 201);
  }

  static async updateGoalTemplate(c: Ctx) {
    const params = Validation.validate(MtssValidation.PARAMS, c.req.param());
    const request = Validation.validate(MtssValidation.GOAL_TEMPLATE_UPDATE, await body(c));
    return c.json({ data: await MtssGoalTemplateService.update(params.id, request, c.get("principal")) });
  }

  static async setGoalTemplateActive(c: Ctx) {
    const params = Validation.validate(MtssValidation.PARAMS, c.req.param());
    const request = Validation.validate(MtssValidation.GOAL_TEMPLATE_ACTIVE, await body(c));
    return c.json({ data: await MtssGoalTemplateService.setActive(params.id, request, c.get("principal")) });
  }

  static async interventionOptions(c: Ctx) {
    const query = Validation.validate(MtssValidation.INTERVENTION_OPTIONS_QUERY, c.req.query());
    return c.json({ data: await MtssInterventionService.options(query, c.get("principal")) });
  }

  static async interventions(c: Ctx) {
    const query = Validation.validate(MtssValidation.INTERVENTION_QUERY, c.req.query());
    return c.json({ data: await MtssInterventionService.list(query, c.get("principal")) });
  }

  static async intervention(c: Ctx) {
    const params = Validation.validate(MtssValidation.PARAMS, c.req.param());
    return c.json({ data: await MtssInterventionService.get(params.id, c.get("principal")) });
  }

  static async startIntervention(c: Ctx) {
    const request = Validation.validate(MtssValidation.INTERVENTION, await body(c));
    return c.json({ data: await MtssInterventionService.create(request, c.get("principal")) }, 201);
  }

  static async updateIntervention(c: Ctx) {
    const params = Validation.validate(MtssValidation.PARAMS, c.req.param());
    const request = Validation.validate(MtssValidation.INTERVENTION_UPDATE, await body(c));
    return c.json({ data: await MtssInterventionService.update(params.id, request, c.get("principal")) });
  }

  static async pauseIntervention(c: Ctx) {
    const params = Validation.validate(MtssValidation.PARAMS, c.req.param());
    const request = Validation.validate(MtssValidation.INTERVENTION_PAUSE, await body(c));
    return c.json({ data: await MtssInterventionService.pause(params.id, request, c.get("principal")) });
  }

  static async resumeIntervention(c: Ctx) {
    const params = Validation.validate(MtssValidation.PARAMS, c.req.param());
    const request = Validation.validate(MtssValidation.INTERVENTION_RESUME, await body(c));
    return c.json({ data: await MtssInterventionService.resume(params.id, request, c.get("principal")) });
  }

  static async endIntervention(c: Ctx) {
    const params = Validation.validate(MtssValidation.PARAMS, c.req.param());
    const request = Validation.validate(MtssValidation.INTERVENTION_END, await body(c));
    return c.json({ data: await MtssInterventionService.end(params.id, request, c.get("principal")) });
  }

  static async setInterventionOwner(c: Ctx) {
    const params = Validation.validate(MtssValidation.PARAMS, c.req.param());
    const request = Validation.validate(MtssValidation.INTERVENTION_OWNER, await body(c));
    return c.json({ data: await MtssInterventionService.setOwner(params.id, request, c.get("principal")) });
  }

  static async checkIns(c: Ctx) {
    const params = Validation.validate(MtssValidation.PARAMS, c.req.param());
    return c.json({ data: await MtssInterventionService.checkIns(params.id, c.get("principal")) });
  }

  static async addCheckIn(c: Ctx) {
    const params = Validation.validate(MtssValidation.PARAMS, c.req.param());
    const request = Validation.validate(MtssValidation.CHECK_IN, await body(c));
    return c.json({ data: await MtssInterventionService.addCheckIn(params.id, request, c.get("principal")) }, 201);
  }

  static async updateCheckIn(c: Ctx) {
    const params = Validation.validate(MtssValidation.PARAMS, c.req.param());
    const request = Validation.validate(MtssValidation.CHECK_IN_UPDATE, await body(c));
    return c.json({ data: await MtssInterventionService.updateCheckIn(params.id, request, c.get("principal")) });
  }

  static async students(c: Ctx) {
    const query = Validation.validate(MtssValidation.STUDENT_QUERY, c.req.query());
    return c.json({ data: await MtssCaseService.students(query, c.get("principal")) });
  }

  static async people(c: Ctx) {
    const query = Validation.validate(MtssValidation.PEOPLE_QUERY, c.req.query());
    return c.json({ data: await MtssCaseService.people(query) });
  }

  static async cases(c: Ctx) {
    const query = Validation.validate(MtssValidation.CASE_QUERY, c.req.query());
    return c.json({ data: await MtssCaseService.list(query, c.get("principal")) });
  }

  static async getCase(c: Ctx) {
    const params = Validation.validate(MtssValidation.PARAMS, c.req.param());
    return c.json({ data: await MtssCaseService.get(params.id, c.get("principal")) });
  }

  static async openCase(c: Ctx) {
    const request = Validation.validate(MtssValidation.OPEN_CASE, await body(c));
    return c.json({ data: await MtssCaseService.open(request, c.get("principal")) }, 201);
  }

  static async updateCase(c: Ctx) {
    const params = Validation.validate(MtssValidation.PARAMS, c.req.param());
    const request = Validation.validate(MtssValidation.CASE_UPDATE, await body(c));
    return c.json({ data: await MtssCaseService.update(params.id, request, c.get("principal")) });
  }

  static async setLead(c: Ctx) {
    const params = Validation.validate(MtssValidation.PARAMS, c.req.param());
    const request = Validation.validate(MtssValidation.LEAD, await body(c));
    return c.json({ data: await MtssCaseService.setLead(params.id, request, c.get("principal")) });
  }

  static async decisions(c: Ctx) {
    const params = Validation.validate(MtssValidation.PARAMS, c.req.param());
    return c.json({ data: await MtssDecisionService.forCase(params.id, c.get("principal")) });
  }

  static async decisionQueue(c: Ctx) {
    const query = Validation.validate(MtssValidation.DECISION_QUERY, c.req.query());
    return c.json({ data: await MtssDecisionService.queue(query, c.get("principal")) });
  }

  static async propose(c: Ctx) {
    const params = Validation.validate(MtssValidation.PARAMS, c.req.param());
    const request = Validation.validate(MtssValidation.PROPOSE, await body(c));
    return c.json({ data: await MtssDecisionService.propose(params.id, request, c.get("principal")) }, 201);
  }

  static async approve(c: Ctx) {
    const params = Validation.validate(MtssValidation.PARAMS, c.req.param());
    const request = Validation.validate(MtssValidation.DECIDE, await body(c));
    return c.json({ data: await MtssDecisionService.approve(params.id, request, c.get("principal")) });
  }

  static async reject(c: Ctx) {
    const params = Validation.validate(MtssValidation.PARAMS, c.req.param());
    const request = Validation.validate(MtssValidation.REJECT, await body(c));
    return c.json({ data: await MtssDecisionService.reject(params.id, request, c.get("principal")) });
  }

  static async withdraw(c: Ctx) {
    const params = Validation.validate(MtssValidation.PARAMS, c.req.param());
    const request = Validation.validate(MtssValidation.DECIDE, await body(c));
    return c.json({ data: await MtssDecisionService.withdraw(params.id, request, c.get("principal")) });
  }

  static async setTeam(c: Ctx) {
    const params = Validation.validate(MtssValidation.PARAMS, c.req.param());
    const request = Validation.validate(MtssValidation.TEAM, await body(c));
    return c.json({ data: await MtssCaseService.setTeam(params.id, request, c.get("principal")) });
  }
}
