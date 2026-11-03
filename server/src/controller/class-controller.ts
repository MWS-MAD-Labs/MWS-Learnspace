import type { Context } from "hono";
import { ClassService } from "../service/class-service";
import { StudentService } from "../service/student-service";
import type { AuthVariables } from "../type/hono-context";
import { ClassValidation } from "../validation/class-validation";
import { Validation } from "../validation/validation";

export class ClassController {
  static async list(c: Context<{ Variables: AuthVariables }>) {
    const query = Validation.validate(ClassValidation.CLASS_QUERY, c.req.query());
    return c.json({ data: await ClassService.list(c.get("principal"), query.academic_year_id) });
  }

  static async listStudents(c: Context<{ Variables: AuthVariables }>) {
    const params = Validation.validate(ClassValidation.CLASS_PARAMS, c.req.param());
    return c.json({ data: await StudentService.listForClass(params.id, c.get("principal")) });
  }
}
