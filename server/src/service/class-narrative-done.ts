import { NarrativeDoneProblem, type NarrativePart } from "../constants/class-narrative";
import { unknownTokens } from "../utils/narrative-tokens";

export type DoneInput = {
  // A monthly subject writes its objectives and the level of every student at each; a Mid Semester or Semester one writes the words of groups.
  monthly: boolean;
  focus: string;
  objectives: number;
  // How many students have no level yet, over every objective of a monthly subject.
  unleveled: number;
  // The parts every group writes.
  parts: readonly NarrativePart[];
  groups: { level?: number; is_rest: boolean; member_count?: number; texts: Record<string, string | undefined> }[];
  // How many levels the scale of the unit has for this kind of report.
  scale: number;
  // The active students of the class, and how many of them a group names.
  students: number;
  named: number;
  // The subjects of the class, for {subject_teacher:X}.
  subjects?: readonly string[];
};

// What is still missing before a subject is marked as done; empty when it is complete. A month has no focus for each subject: the summary writes it.
export function doneProblems(input: DoneInput): NarrativeDoneProblem[] {
  const found: NarrativeDoneProblem[] = [];
  if (input.monthly) {
    if (input.objectives === 0) found.push(NarrativeDoneProblem.NO_OBJECTIVES);
    else if (input.unleveled > 0) found.push(NarrativeDoneProblem.LEVELS_MISSING);
    return found;
  }
  if (input.focus.trim() === "") found.push(NarrativeDoneProblem.NO_FOCUS);
  return found.concat(groupProblems(input));
}

// The homeroom summary: the general focus, every student in a group (or a group of the rest) and every part written in every group.
type SummaryLevelsInput = Pick<DoneInput, "parts" | "groups" | "students" | "named" | "scale" | "subjects"> & { levels: readonly number[] };

export function summaryProblems(input: SummaryLevelsInput & { focus_general: string }): NarrativeDoneProblem[] {
  const focus = input.focus_general.trim() === "" ? [NarrativeDoneProblem.NO_FOCUS] : [];
  return focus.concat(summaryLevelProblems(input));
}

export function summaryLevelProblems(input: SummaryLevelsInput): NarrativeDoneProblem[] {
  const found: NarrativeDoneProblem[] = [];
  if (!Array.from({ length: input.scale }, (_, index) => index + 1).every((level) => input.levels.includes(level))) found.push(NarrativeDoneProblem.SUMMARY_LEVELS_MISSING);
  return found.concat(groupProblems(input));
}

function groupProblems(input: Pick<DoneInput, "parts" | "groups" | "students" | "named" | "scale" | "subjects">): NarrativeDoneProblem[] {
  const found: NarrativeDoneProblem[] = [];
  if (input.groups.some((group) => (group.level ?? 0) > input.scale)) found.push(NarrativeDoneProblem.LEVEL_NOT_IN_SCALE);
  const hasRest = input.groups.some((group) => group.is_rest);
  if (input.students > 0 && (input.groups.length === 0 || (!hasRest && input.named < input.students))) found.push(NarrativeDoneProblem.STUDENTS_LEFT_OUT);
  if (input.groups.some((group) => (group.is_rest || group.member_count === undefined || group.member_count > 0) && input.parts.some((part) => (group.texts[part] ?? "").trim() === ""))) found.push(NarrativeDoneProblem.TEXT_MISSING);
  if (input.groups.some((group) => input.parts.some((part) => unknownTokens(group.texts[part] ?? "", input.subjects ?? []).length > 0))) found.push(NarrativeDoneProblem.UNKNOWN_TOKEN);
  return found;
}
