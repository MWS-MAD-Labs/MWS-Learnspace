import { fetchIepQueueCounts, fetchIepWork } from "#lib/api/iep-api.ts";
import { AttentionKey } from "#lib/constants/attention.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { fetchNotificationAttention } from "#lib/api/user-notification-api.ts";
import { workAttention, type AttentionSource } from "./attention.ts";

// What each feature says it has waiting. The coordinator and the director have the IEP lists to work through.
export const ATTENTION_SOURCES: Partial<Record<AttentionKey, AttentionSource>> = {
  [AttentionKey.IEP]: {
    permissions: [Permission.IEP_MANAGE, Permission.IEP_APPROVE],
    load: async () => {
      const result = await fetchIepQueueCounts();
      return result.status === LoadStatus.OK ? result.data.waiting : null;
    },
  },
  // The SE teacher has the weeks of their students to write.
  [AttentionKey.IEP_WORK]: {
    permissions: [Permission.IEP_WRITE],
    load: async () => {
      const result = await fetchIepWork();
      return result.status === LoadStatus.OK ? workAttention(result.data) : null;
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
