import type { prismaClient } from "../lib/prisma";

type Db = Pick<typeof prismaClient, "iepGoal">;

// A goal is told apart by its number, not its sentence: the first goal written for a student is Goal 1, the next Goal 2, and so on.
// A goal carried into the next week keeps the number of the first goal of its chain, and a goal reached keeps its number too, so the
// number is the same in every week, report and page.
export async function goalNumbersOf(db: Db, studentId: string): Promise<Map<string, number>> {
  const firsts = await db.iepGoal.findMany({ where: { origin_goal_id: null, plan: { student_id: studentId } }, orderBy: [{ created_at: "asc" }, { id: "asc" }], select: { id: true } });
  return new Map(firsts.map((goal, index) => [goal.id, index + 1]));
}

// The number of a goal: that of the first goal of its chain. A goal of a chain that is gone counts as the first.
export const goalNumberOf = (numbers: ReadonlyMap<string, number>, goal: { id: string; origin_goal_id: string | null }): number => numbers.get(goal.origin_goal_id ?? goal.id) ?? 1;
