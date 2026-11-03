import type { Context } from "hono";
import { TeachingAssignmentService } from "../service/teaching-assignment-service";
import type { AuthVariables } from "../type/hono-context";

export class TeachingAssignmentController {
  static async listMine(c: Context<{ Variables: AuthVariables }>) {
    return c.json({ data: await TeachingAssignmentService.listForPerson(c.get("principal").claims.sub) });
  }
}
