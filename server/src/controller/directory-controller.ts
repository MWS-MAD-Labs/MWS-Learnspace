import type { Context } from "hono";
import { DirectoryService } from "../service/directory-service";
import type { AuthVariables } from "../type/hono-context";
import { DirectoryValidation } from "../validation/directory-validation";
import { Validation } from "../validation/validation";

type Ctx = Context<{ Variables: AuthVariables }>;

export class DirectoryController {
  static async students(c: Ctx) {
    return c.json({ data: await DirectoryService.students(Validation.validate(DirectoryValidation.STUDENTS, c.req.query()), c.get("principal")) });
  }

  static async teachers(c: Ctx) {
    return c.json({ data: await DirectoryService.teachers(Validation.validate(DirectoryValidation.TEACHERS, c.req.query()), c.get("principal")) });
  }
}
