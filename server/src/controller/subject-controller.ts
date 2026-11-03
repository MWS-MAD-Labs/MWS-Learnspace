import type { Context } from "hono";
import { SubjectService } from "../service/subject-service";

export class SubjectController {
  static async list(c: Context) {
    return c.json({ data: await SubjectService.list() });
  }
}
