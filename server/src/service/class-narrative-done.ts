import { NarrativeDoneProblem, type NarrativePart } from "../constants/class-narrative";
import type { Religion } from "../generated/prisma/client";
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
  // A subject written per religion: students without a religion, and religions of the class without an objective.
  religion_missing?: number;
  religions_uncovered?: number;
  // Objectives with no religion, written before the subject was per religion.
  religion_unset?: number;
};

export type LevelledStudent = { id: string; religion: Religion | null };
export type LevelledObjective = { id: string; religion?: Religion };

// The students an objective assesses: those of its religion, or all for an objective of no religion.
export const assessedBy = <T extends LevelledStudent>(objective: LevelledObjective, students: readonly T[]): T[] =>
  objective.religion ? students.filter((student) => student.religion === objective.religion) : [...students];

// What a monthly subject still lacks: cells without a level, and for a subject written per religion the students without one and the religions without an objective.
export function monthlyCounts(objectives: readonly LevelledObjective[], levels: Record<string, Record<string, number>>, students: readonly LevelledStudent[], byReligion: boolean) {
  const unleveled = objectives.reduce((sum, objective) => sum + assessedBy(objective, students).filter((student) => levels[objective.id]?.[student.id] === undefined).length, 0);
  if (!byReligion) return { objectives: objectives.length, unleveled, religion_missing: 0, religions_uncovered: 0, religion_unset: 0 };
  const present = new Set(students.flatMap((student) => (student.religion ? [student.religion] : [])));
  const covered = new Set(objectives.flatMap((objective) => (objective.religion ? [objective.religion] : [])));
  return { objectives: objectives.length, unleveled, religion_missing: students.filter((student) => !student.religion).length, religions_uncovered: [...present].filter((religion) => !covered.has(religion)).length, religion_unset: objectives.filter((objective) => !objective.religion).length };
}

// What is still missing before a subject is marked as done; empty when it is complete. A month has no focus for each subject: the summary writes it.
export function doneProblems(input: DoneInput): NarrativeDoneProblem[] {
  const found: NarrativeDoneProblem[] = [];
  if (input.monthly) {
    if (input.objectives === 0) found.push(NarrativeDoneProblem.NO_OBJECTIVES);
    else if (input.unleveled > 0) found.push(NarrativeDoneProblem.LEVELS_MISSING);
    if ((input.religion_missing ?? 0) > 0) found.push(NarrativeDoneProblem.RELIGION_MISSING);
    if (input.objectives > 0 && (input.religions_uncovered ?? 0) > 0) found.push(NarrativeDoneProblem.RELIGION_NO_OBJECTIVES);
    if ((input.religion_unset ?? 0) > 0) found.push(NarrativeDoneProblem.OBJECTIVE_RELIGION_MISSING);
    return found;
  }
  if (input.focus.trim() === "") found.push(NarrativeDoneProblem.NO_FOCUS);
  return found.concat(groupProblems(input));
}

// The homeroom summary: the general focus, every student in a group (or a group of the rest) and every part written in every group.
export function summaryProblems(input: Pick<DoneInput, "parts" | "groups" | "students" | "named" | "scale" | "subjects"> & { focus_general: string; levels: readonly number[] }): NarrativeDoneProblem[] {
  const found = input.focus_general.trim() === "" ? [NarrativeDoneProblem.NO_FOCUS] : [];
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
