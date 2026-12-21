import { NarrativeRequiredSection, SUMMARY_SECTION } from "../constants/class-narrative";

// Who sees which part of a narrative. A teacher who only writes sees the subjects they write, and the homeroom teacher the summary too; the reviewers of the
// unit and those who manage or read every class see it all.
export type NarrativeViewer = { personId: string; reviewer: boolean; manages: boolean; readsAll: boolean; homeroom: boolean };

export const seesAll = (viewer: NarrativeViewer) => viewer.reviewer || viewer.manages || viewer.readsAll;

export const seesSummary = (viewer: NarrativeViewer) => seesAll(viewer) || viewer.homeroom;

export function visibleSections<T extends { subject_id: string }>(sections: readonly T[], writers: ReadonlyMap<string, readonly string[]>, viewer: NarrativeViewer): T[] {
  if (seesAll(viewer)) return [...sections];
  return sections.filter((section) => (writers.get(section.subject_id) ?? []).includes(viewer.personId));
}

// The name and the writers of every section, whoever reads it, so a point of a revision on a section the reader does not see can still be named.
export function sectionsOf(
  subjects: readonly { subject_id: string; subject_name: string; writers: { name: string }[] }[],
  summary: { writers: { name: string }[] } | null,
  events: readonly { id: string; title: string }[] = [],
): { key: string; name: string; writers: string[] }[] {
  return [
    ...subjects.map((row) => ({ key: row.subject_id, name: row.subject_name, writers: row.writers.map((writer) => writer.name) })),
    ...(summary ? [{ key: "summary", name: SUMMARY_SECTION, writers: summary.writers.map((writer) => writer.name) }] : []),
    ...events.map((row) => ({ key: `event:${row.id}`, name: row.title, writers: [] })),
  ];
}

// How many required sections are done, and what still waits, over every subject and the summary, whoever reads it.
export function progressOf(
  subjects: readonly { subject_id: string; subject_name: string; writers: { name: string }[]; has_writer: boolean; done: boolean }[],
  summary: { writers: { name: string }[]; has_writer: boolean; done: boolean; focus_done?: boolean; levels_done?: boolean } | null,
  // The events of a Mid Semester or Semester narrative, each written by the homeroom teacher.
  events: readonly { id: string; title: string; done: boolean }[] = [],
  requiredSection?: { name: string; done: boolean },
): { done: number; total: number; pending: { key: string; name: string; writers: string[] }[] } {
  const needed = [
    ...subjects.filter((row) => row.has_writer).map((row) => ({ key: row.subject_id, name: row.subject_name, writers: row.writers.map((writer) => writer.name), done: row.done })),
    ...(summary?.has_writer ? [
      { key: NarrativeRequiredSection.SUMMARY_FOCUS_KEY, name: NarrativeRequiredSection.SUMMARY_FOCUS, writers: summary.writers.map((writer) => writer.name), done: summary.focus_done ?? summary.done },
      { key: NarrativeRequiredSection.SUMMARY_LEVELS_KEY, name: NarrativeRequiredSection.SUMMARY_LEVELS, writers: summary.writers.map((writer) => writer.name), done: summary.levels_done ?? summary.done },
    ] : []),
    ...events.map((row) => ({ key: `event:${row.id}`, name: row.title, writers: [], done: row.done })),
    ...(requiredSection ? [{ key: NarrativeRequiredSection.PHOTOS_KEY, name: requiredSection.name, writers: [], done: requiredSection.done }] : []),
  ];
  return { done: needed.filter((row) => row.done).length, total: needed.length, pending: needed.filter((row) => !row.done).map(({ key, name, writers }) => ({ key, name, writers })) };
}
