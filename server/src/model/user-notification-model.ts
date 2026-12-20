import type { ClassReportKind, UserNotificationKind } from "../generated/prisma/client";

export type UserNotificationItem = {
  id: string;
  kind: UserNotificationKind;
  class: { id: string; name: string };
  report_kind: ClassReportKind;
  period: string;
  created_at: string;
};

export type UserNotificationListResponse = { items: UserNotificationItem[]; unread: number };
