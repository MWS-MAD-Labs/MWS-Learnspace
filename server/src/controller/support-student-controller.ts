import type { Context } from "hono";
import { StudentService } from "../service/student-service";
import type { AuthVariables } from "../type/hono-context";

export class SupportStudentController {
  static async listMine(c: Context<{ Variables: AuthVariables }>) {
    return c.json({ data: await StudentService.listSupported(c.get("principal").claims.sub) });
  }
}
