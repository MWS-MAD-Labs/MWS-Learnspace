import type { AttentionKind } from "../constants/class-attention";

// A student who needs a look and why: the kind, how many (subjects, absences, interventions), and the words for it.
export type ClassAttentionResponse = {
  students: { id: string; full_name: string; reasons: { kind: AttentionKind; count: number; detail: string }[] }[];
};
