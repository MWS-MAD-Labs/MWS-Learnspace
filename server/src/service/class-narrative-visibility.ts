// Who sees which part of a narrative. A teacher who only writes sees the subjects they write, and the homeroom teacher the summary too; the reviewers of the
// unit and those who manage or read every class see it all.
export type NarrativeViewer = { personId: string; reviewer: boolean; manages: boolean; readsAll: boolean; homeroom: boolean };

export const seesAll = (viewer: NarrativeViewer) => viewer.reviewer || viewer.manages || viewer.readsAll;

export const seesSummary = (viewer: NarrativeViewer) => seesAll(viewer) || viewer.homeroom;

export function visibleSections<T extends { subject_id: string }>(sections: readonly T[], writers: ReadonlyMap<string, readonly string[]>, viewer: NarrativeViewer): T[] {
  if (seesAll(viewer)) return [...sections];
  return sections.filter((section) => (writers.get(section.subject_id) ?? []).includes(viewer.personId));
}

// How many of the parts that have a writer are done, over every subject and the summary, whoever reads it.
export function progressOf(subjects: readonly { has_writer: boolean; done: boolean }[], summary: { has_writer: boolean; done: boolean } | null): { done: number; total: number } {
  const needed = [...subjects.filter((row) => row.has_writer), ...(summary?.has_writer ? [summary] : [])];
  return { done: needed.filter((row) => row.done).length, total: needed.length };
}
