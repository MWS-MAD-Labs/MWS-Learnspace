import type { Context } from "hono";
import { AcademicYearService } from "../service/academic-year-service";

export class AcademicYearController {
  static async list(c: Context) {
    return c.json({ data: await AcademicYearService.list() });
  }
}
