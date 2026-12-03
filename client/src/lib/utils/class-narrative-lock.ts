import type { ClassNarrative } from "#lib/validation/class-narrative.ts";

// What the narrative of the class writes into the report, as the server keeps it: a subject once its part of the narrative is saved, and the parts of
// the homeroom teacher once a subject the homeroom teacher holds is in it. Nothing is locked while there is no narrative.
export type NarrativeLocks = { subjects: ReadonlySet<string>; homeroom: boolean };

export const NO_LOCKS: NarrativeLocks = { subjects: new Set(), homeroom: false };

export function locksOf(narrative: Pick<ClassNarrative, "subjects"> | null): NarrativeLocks {
  const written = (narrative?.subjects ?? []).filter((subject) => subject.version > 0);
  return { subjects: new Set(written.map((subject) => subject.subject_id)), homeroom: written.some((subject) => subject.homeroom_held) };
}
