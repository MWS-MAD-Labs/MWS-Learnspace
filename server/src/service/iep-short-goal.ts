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

// A goal may follow only a short term goal of the student's own IEP of a semester.
export async function assertShortGoalOf(db: Db, studentId: string, shortGoalId: string | null): Promise<void> {
  if (shortGoalId === null) return;
  if (!(await shortGoalNumbersOf(db, studentId)).has(shortGoalId)) throw new ResponseError(400, IepErrorMessage.SHORT_GOAL_NOT_FOUND);
}
