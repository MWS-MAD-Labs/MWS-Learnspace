import type { Context } from "hono";
import { UserNotificationService } from "../service/user-notification-service";
import type { AuthVariables } from "../type/hono-context";
import { Validation } from "../validation/validation";
import { UserNotificationValidation } from "../validation/user-notification-validation";

type C = Context<{ Variables: AuthVariables }>;

export class UserNotificationController {
  static list = async (c: C) => c.json({ data: await UserNotificationService.list(c.get("principal").user.id) });

  static attention = async (c: C) => c.json({ data: await UserNotificationService.attention(c.get("principal").user.id) });

  static classAttention = async (c: C) => {
    const params = Validation.validate(UserNotificationValidation.CLASS_PARAMS, c.req.param());
    return c.json({ data: await UserNotificationService.classAttention(params.class_id, c.get("principal")) });
  };

  static readReport = async (c: C) => {
    const request = Validation.validate(UserNotificationValidation.REPORT_READ, await c.req.json().catch(() => null));
    return c.json({ data: await UserNotificationService.markReportRead(request, c.get("principal")) });
  };

  static readAll = async (c: C) => {
    Validation.validate(UserNotificationValidation.EMPTY, await c.req.json().catch(() => ({})));
    return c.json({ data: await UserNotificationService.markAllRead(c.get("principal").user.id) });
  };
}
