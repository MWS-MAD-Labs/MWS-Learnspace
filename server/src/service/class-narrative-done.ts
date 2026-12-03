import { NarrativeDoneProblem, type NarrativePart } from "../constants/class-narrative";

export type DoneInput = {
  focus: string;
  // The objectives are written for the monthly report only.
  needsObjectives: boolean;
  objectives: number;
  // The parts every group of the subject writes.
  parts: readonly NarrativePart[];
  groups: { is_rest: boolean; texts: Record<string, string | undefined> }[];
  // The active students of the class, and how many of them a group names.
  students: number;
  named: number;
};

// What is still missing from a subject before it is marked as done; empty when it is complete.
export function doneProblems(input: DoneInput): NarrativeDoneProblem[] {
  const found: NarrativeDoneProblem[] = [];
  if (input.focus.trim() === "") found.push(NarrativeDoneProblem.NO_FOCUS);
  if (input.needsObjectives && input.objectives === 0) found.push(NarrativeDoneProblem.NO_OBJECTIVES);
  const hasRest = input.groups.some((group) => group.is_rest);
  if (input.students > 0 && (input.groups.length === 0 || (!hasRest && input.named < input.students))) found.push(NarrativeDoneProblem.STUDENTS_LEFT_OUT);
  if (input.groups.some((group) => input.parts.some((part) => (group.texts[part] ?? "").trim() === ""))) found.push(NarrativeDoneProblem.TEXT_MISSING);
  return found;
}
