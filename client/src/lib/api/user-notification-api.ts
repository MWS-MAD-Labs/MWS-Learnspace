import { z } from "zod";
import { notificationClassAttentionPath, notificationReadAllPath, notificationReadReportPath, notificationReportAttentionPath } from "#lib/constants/api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { NarrativeKind } from "#lib/constants/class-narrative.ts";
import { HttpStatus } from "#lib/constants/ui.ts";
import { AttentionKey } from "#lib/constants/attention.ts";
import { attention } from "#lib/stores/attention.svelte.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { classReportNotifications } from "#lib/stores/class-report-notifications.svelte.ts";
import type { ApiResult } from "./academic-api.ts";
import { otherStatus } from "./change-result.ts";
import { getJsonWithRefresh, postJsonWithRefresh } from "./http.ts";

const attentionResponse = z.object({ data: z.object({ reports: z.boolean() }).strict() }).strict();
const classAttentionResponse = z.object({ data: z.object({ MONTHLY: z.boolean(), MID_SEMESTER: z.boolean(), SEMESTER: z.boolean() }).strict() }).strict();
const readReportRequest = z.object({ class_id: z.uuid(), report_kind: z.enum(NarrativeKind), period_key: z.string().min(1).max(LIMITS.NOTIFICATION_REPORT_PERIOD_MAX) }).strict();
const classAttentionRequests = new Map<string, number>();

export async function fetchNotificationAttention(): Promise<ApiResult<boolean>> {
  const response = await getJsonWithRefresh(notificationReportAttentionPath);
  if (response.status !== HttpStatus.OK) return otherStatus(response);
  const parsed = attentionResponse.safeParse(response.body);
  return parsed.success ? { status: LoadStatus.OK, data: parsed.data.data.reports } : { status: LoadStatus.UNAVAILABLE };
}

export async function refreshClassReportNotifications(classId: string): Promise<void> {
  const request = (classAttentionRequests.get(classId) ?? 0) + 1;
  classAttentionRequests.set(classId, request);
  const response = await getJsonWithRefresh(notificationClassAttentionPath(classId));
  if (response.status !== HttpStatus.OK || classAttentionRequests.get(classId) !== request) return;
  const parsed = classAttentionResponse.safeParse(response.body);
  if (parsed.success && classAttentionRequests.get(classId) === request) classReportNotifications.set(classId, parsed.data.data);
}

export async function markReportNotificationsRead(classId: string, periodKey: string, kind: NarrativeKind): Promise<void> {
  const request = readReportRequest.safeParse({ class_id: classId, report_kind: kind, period_key: periodKey });
  if (!request.success) return;
  const response = await postJsonWithRefresh(notificationReadReportPath, request.data);
  if (response.status !== HttpStatus.OK) return;
  const current = await fetchNotificationAttention();
  if (current.status === LoadStatus.OK) attention.set(AttentionKey.CLASS_REPORTS, current.data);
  await refreshClassReportNotifications(classId);
}

export async function markAllReportNotificationsRead(): Promise<void> {
  const response = await postJsonWithRefresh(notificationReadAllPath, {});
  if (response.status === HttpStatus.OK) attention.set(AttentionKey.CLASS_REPORTS, false);
}
