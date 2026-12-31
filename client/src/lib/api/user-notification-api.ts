import { z } from "zod";
import { notificationClassAttentionPath, notificationReportAttentionPath } from "#lib/constants/api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { HttpStatus } from "#lib/constants/ui.ts";
import { attention } from "#lib/stores/attention.svelte.ts";
import { classReportNotifications } from "#lib/stores/class-report-notifications.svelte.ts";
import type { ApiResult } from "./academic-api.ts";
import { otherStatus } from "./change-result.ts";
import { getJsonWithRefresh } from "./http.ts";

const attentionResponse = z.object({ data: z.object({ reports: z.number().int().min(0) }).strict() }).strict();
const classAttentionResponse = z.object({ data: z.object({ MONTHLY: z.boolean(), MID_SEMESTER: z.boolean(), SEMESTER: z.boolean() }).strict() }).strict();
const classAttentionRequests = new Map<string, number>();

export async function fetchNotificationAttention(): Promise<ApiResult<number>> {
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

// The menu and the tabs of the class again, whenever the narrative is read: also after each change to it.
export function refreshReportAttention(classId: string): void {
  attention.again();
  void refreshClassReportNotifications(classId);
}
