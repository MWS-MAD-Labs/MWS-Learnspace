import { fetchIepWork, fetchWaitingIepReports } from "#lib/api/iep-api.ts";
import { AttentionKey } from "#lib/constants/attention.ts";
import { IEP_REPORT_PERMISSIONS } from "#lib/constants/navigation.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { fetchNotificationAttention } from "#lib/api/user-notification-api.ts";
import type { AttentionSource } from "./attention.ts";

// What each feature says it has waiting.
export const ATTENTION_SOURCES: Partial<Record<AttentionKey, AttentionSource>> = {
  // The same list as on Reports, so the number is what the list shows.
  [AttentionKey.IEP_REPORTS]: {
    permissions: IEP_REPORT_PERMISSIONS,
    load: async () => {
      const result = await fetchWaitingIepReports();
      return result.status === LoadStatus.OK ? result.data.length : null;
    },
  },
  // The SE teacher has the weeks of their students to write.
  [AttentionKey.IEP_WORK]: {
    permissions: [Permission.IEP_WRITE],
    load: async () => {
      const result = await fetchIepWork();
      return result.status === LoadStatus.OK ? result.data.attention : null;
    },
  },
  [AttentionKey.CLASS_REPORTS]: {
    permissions: [Permission.REPORT_READ],
    load: async () => {
      const result = await fetchNotificationAttention();
      return result.status === LoadStatus.OK ? result.data : null;
    },
  },
};
