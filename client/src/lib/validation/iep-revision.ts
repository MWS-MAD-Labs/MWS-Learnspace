import { z } from "zod";
import { IepRevisionTarget } from "#lib/constants/iep.ts";
import { LIMITS } from "#lib/constants/limits.ts";

// One field of the week the coordinator asked to be put right, and whether the SE teacher marked it fixed. Shapes from docs/server/api-iep.md.
export const revisionItemSchema = z.object({
  id: z.uuid(),
  target: z.enum(IepRevisionTarget),
  ref: z.string().max(64).nullable(),
  comment: z.string().min(1).max(LIMITS.IEP_REVISION_ITEM_MAX),
  resolved: z.boolean(),
});
export type RevisionItem = z.infer<typeof revisionItemSchema>;
