import type { TeacherRole } from "../generated/prisma/client";

// A subject key and a job position key are written the same way: extra spaces collapsed, lower case.
export const keyOf = (value: string) => value.replace(/\s+/g, " ").trim().toLowerCase();

export type FocusAreaRule = { subject_key: string | null; job_position_key: string | null; role: TeacherRole | null };

// What a rule looks at in a teaching assignment.
export type AssignmentFacts = { role: TeacherRole; subject_key: string | null; job_position: string | null };

// A rule fits an assignment when it fits every condition the rule has. A condition the rule does not have is not looked at.
export const ruleFits = (rule: FocusAreaRule, assignment: AssignmentFacts): boolean =>
  (rule.subject_key === null || rule.subject_key === assignment.subject_key) &&
  (rule.job_position_key === null || (assignment.job_position !== null && rule.job_position_key === keyOf(assignment.job_position))) &&
  (rule.role === null || rule.role === assignment.role);

// A focus area is open to someone when one of its rules fits one of their assignments in the class.
export const openToAssignments = (rules: readonly FocusAreaRule[], assignments: readonly AssignmentFacts[]): boolean =>
  rules.some((rule) => assignments.some((assignment) => ruleFits(rule, assignment)));
