import type { Context } from "hono";
import { ReportScaleService } from "../service/report-scale-service";
import { ReviewChainService } from "../service/review-chain-service";
import { SubjectScaleService } from "../service/subject-scale-service";
import type { AuthVariables } from "../type/hono-context";
import { ClassNarrativeValidation } from "../validation/class-narrative-validation";
import { Validation } from "../validation/validation";

export class ReviewChainController {
  static async set(c: Context<{ Variables: AuthVariables }>) {
    const params = Validation.validate(ClassNarrativeValidation.UNIT_PARAMS, c.req.param());
    const request = Validation.validate(ClassNarrativeValidation.SET_PHASES, await c.req.json().catch(() => null));
    return c.json({ data: await ReviewChainService.set(params.id, request, c.get("principal")) });
  }

  static async setScale(c: Context<{ Variables: AuthVariables }>) {
    const params = Validation.validate(ClassNarrativeValidation.UNIT_PARAMS, c.req.param());
    const request = Validation.validate(ClassNarrativeValidation.SET_SCALE, await c.req.json().catch(() => null));
    return c.json({ data: await ReportScaleService.set(params.id, request, c.get("principal")) });
  }

  static async setSubjectScale(c: Context<{ Variables: AuthVariables }>) {
    const params = Validation.validate(ClassNarrativeValidation.UNIT_PARAMS, c.req.param());
    const request = Validation.validate(ClassNarrativeValidation.SET_SUBJECT_SCALE, await c.req.json().catch(() => null));
    return c.json({ data: await SubjectScaleService.set(params.id, request, c.get("principal")) });
  }

  static async candidates(c: Context<{ Variables: AuthVariables }>) {
    const params = Validation.validate(ClassNarrativeValidation.UNIT_PARAMS, c.req.param());
    const query = Validation.validate(ClassNarrativeValidation.CANDIDATES_QUERY, c.req.query());
    return c.json({ data: await ReviewChainService.candidates(params.id, query.kind, c.get("principal")) });
  }

  static async classSet(c: Context<{ Variables: AuthVariables }>) {
    const params = Validation.validate(ClassNarrativeValidation.CLASS_PARAMS, c.req.param());
    const request = Validation.validate(ClassNarrativeValidation.SET_PHASES, await c.req.json().catch(() => null));
    return c.json({ data: await ReviewChainService.setClass(params.id, request, c.get("principal")) });
  }

  static async classGet(c: Context<{ Variables: AuthVariables }>) {
    const params = Validation.validate(ClassNarrativeValidation.CLASS_PARAMS, c.req.param());
    const query = Validation.validate(ClassNarrativeValidation.CANDIDATES_QUERY, c.req.query());
    return c.json({ data: await ReviewChainService.getClass(params.id, query.kind, c.get("principal")) });
  }

  static async classCandidates(c: Context<{ Variables: AuthVariables }>) {
    const params = Validation.validate(ClassNarrativeValidation.CLASS_PARAMS, c.req.param());
    const query = Validation.validate(ClassNarrativeValidation.CANDIDATES_QUERY, c.req.query());
    return c.json({ data: await ReviewChainService.classCandidates(params.id, query.kind, c.get("principal")) });
  }
}
