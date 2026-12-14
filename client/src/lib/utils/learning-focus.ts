import { paragraphsOf } from "#lib/utils/class-narrative-sections.ts";

// The learning focus of a month as the school writes it: the general paragraph first, then a paragraph for each subject that wrote one. `label` names
// the subject a paragraph comes from, for those who check it; the sheet reads the paragraphs alone.
export type FocusBlock = { label: string | null; text: string };

export const composeLearningFocus = (general: string, subjects: readonly { name: string; focus: string }[]): FocusBlock[] => [
  ...(general.trim() === "" ? [] : [{ label: null, text: general.trim() }]),
  ...subjects.filter((subject) => subject.focus.trim() !== "").map((subject) => ({ label: subject.name, text: subject.focus.trim() })),
];

// A report written with a general focus reads as one text; one without it (the months before) keeps the table of subjects.
export const readsAsOneText = (general: string | undefined) => (general ?? "").trim() !== "";

// A text pasted from a document breaks at the end of each of its lines: those breaks are dropped so the words fill the width, and a blank line
// still starts a new paragraph.
export const flowingParagraphs = (text: string) => paragraphsOf(text).map((part) => part.replace(/\s*\n\s*/g, " "));
