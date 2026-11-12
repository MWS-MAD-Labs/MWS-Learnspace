import { fetchIepQueueCounts } from "#lib/api/iep-api.ts";
import { AttentionKey } from "#lib/constants/attention.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import { Permission } from "#lib/constants/permissions.ts";
import type { AttentionSource } from "./attention.ts";

// What each feature says it has waiting. The coordinator and the director have the IEP lists to work through.
export const ATTENTION_SOURCES: Partial<Record<AttentionKey, AttentionSource>> = {
  [AttentionKey.IEP]: {
    permissions: [Permission.IEP_MANAGE, Permission.IEP_APPROVE],
    load: async () => {
      const result = await fetchIepQueueCounts();
      return result.status === LoadStatus.OK ? result.data.attention : null;
    },
  },
};
