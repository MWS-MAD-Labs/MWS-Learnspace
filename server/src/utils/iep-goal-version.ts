import type { Prisma } from "../generated/prisma/client";

// The version of a goal that is in force: the latest one the coordinator approved, and until one is, the latest written. A goal changed after
// it was approved waits for review with its new words, while the weeks go on with the approved ones.
export const IN_FORCE_ORDER: Prisma.IepGoalVersionOrderByWithRelationInput[] = [{ approved_at: { sort: "desc", nulls: "last" } }, { version: "desc" }];
