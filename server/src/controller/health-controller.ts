import type { Context } from "hono";
import { DependencyStatus } from "../model/health-model";
import { HealthService } from "../service/health-service";

export class HealthController {
  static async check(c: Context) {
    const data = await HealthService.check();
    return c.json({ data }, data.status === DependencyStatus.UP ? 200 : 503);
  }
}
