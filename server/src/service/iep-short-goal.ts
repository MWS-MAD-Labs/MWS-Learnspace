import { IepErrorMessage } from "../constants/iep";
import { IepProgramSection } from "../constants/iep-program";
import { ResponseError } from "../error/response-error";
import type { prismaClient } from "../lib/prisma";
import { numberGoals } from "../model/iep-program-model";
import type { IepProgramSections } from "../validation/iep-program-validation";

type Db = Pick<typeof prismaClient, "iepProgram">;

// The short term goals of the IEPs of a semester of a student, by id, with their numbers (1.1, 1.2).
export async function shortGoalNumbersOf(db: Db, studentId: string): Promise<Map<string, string>> {
  const programs = await db.iepProgram.findMany({ where: { student_id: studentId }, select: { content: true } });
  const numbers = new Map<string, string>();
  for (const program of programs) {
    const goals = (program.content as unknown as IepProgramSections)[IepProgramSection.GOALS];
    if (!goals) continue;
    for (const goal of numberGoals(goals).goals) for (const short of goal.short_goals) numbers.set(short.id, short.number);
  }
  return numbers;
}

// Where a short term goal sits: its own number and the long term goal it is under, as the IEP of the semester holds them.
export type ShortGoalLink = { short_goal: { id: string; number: string }; long_goal: { id: string; number: string; area: string; statement: string } };

// The long term goal of each short term goal of the IEPs of a student, by the id of the short term goal.
export async function shortGoalLinksOf(db: Db, studentId: string): Promise<Map<string, ShortGoalLink>> {
  const programs = await db.iepProgram.findMany({ where: { student_id: studentId }, select: { content: true } });
  const links = new Map<string, ShortGoalLink>();
  for (const program of programs) {
    const goals = (program.content as unknown as IepProgramSections)[IepProgramSection.GOALS];
    if (!goals) continue;
    for (const goal of numberGoals(goals).goals) {
      for (const short of goal.short_goals) links.set(short.id, { short_goal: { id: short.id, number: short.number }, long_goal: { id: goal.id, number: goal.number, area: goal.area, statement: goal.statement } });
    }
  }
  return links;
}

// A goal may follow only a short term goal of the student's own IEP of a semester.
export async function assertShortGoalOf(db: Db, studentId: string, shortGoalId: string | null): Promise<void> {
  if (shortGoalId === null) return;
  if (!(await shortGoalNumbersOf(db, studentId)).has(shortGoalId)) throw new ResponseError(400, IepErrorMessage.SHORT_GOAL_NOT_FOUND);
}
