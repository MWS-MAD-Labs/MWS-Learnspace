import type { Context } from "hono";
import { ClassService } from "../service/class-service";
import { StudentService } from "../service/student-service";
import type { AuthVariables } from "../type/hono-context";
import { ClassAttentionService } from "../service/class-attention-service";
import { ClassSubjectService } from "../service/class-subject-service";
import { ClassValidation } from "../validation/class-validation";
import { RosterValidation } from "../validation/roster-validation";
import { Validation } from "../validation/validation";

export class ClassController {
  static async list(c: Context<{ Variables: AuthVariables }>) {
    const query = Validation.validate(ClassValidation.CLASS_QUERY, c.req.query());
    return c.json({ data: await ClassService.list(c.get("principal"), query.academic_year_id) });
  }

  static async roster(c: Context<{ Variables: AuthVariables }>) {
    const params = Validation.validate(ClassValidation.CLASS_PARAMS, c.req.param());
    const query = Validation.validate(RosterValidation.QUERY, c.req.query());
    return c.json({ data: await StudentService.rosterForClass(params.id, query, c.get("principal")) });
  }

  static async teachers(c: Context<{ Variables: AuthVariables }>) {
    const params = Validation.validate(ClassValidation.CLASS_PARAMS, c.req.param());
    return c.json({ data: await StudentService.teachersOfClass(params.id, c.get("principal")) });
  }

  static async attention(c: Context<{ Variables: AuthVariables }>) {
    const params = Validation.validate(ClassValidation.CLASS_PARAMS, c.req.param());
    return c.json({ data: await ClassAttentionService.forClass(params.id, c.get("principal")) });
  }

  static async subjects(c: Context<{ Variables: AuthVariables }>) {
    const params = Validation.validate(ClassValidation.CLASS_PARAMS, c.req.param());
    return c.json({ data: await ClassSubjectService.listForClass(params.id, c.get("principal")) });
  }

  static async listStudents(c: Context<{ Variables: AuthVariables }>) {
    const params = Validation.validate(ClassValidation.CLASS_PARAMS, c.req.param());
    return c.json({ data: await StudentService.listForClass(params.id, c.get("principal")) });
  }
}
