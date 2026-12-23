import { SCHOOL_TIME_ZONE } from "../constants/attendance";
import { IepProgramSection } from "../constants/iep-program";
import type { prismaClient } from "../lib/prisma";
import { parseIsoDate, todayIn } from "../utils/date";
import type { IepProgramSections } from "../validation/iep-program-validation";

type Db = Pick<typeof prismaClient, "iepPlan" | "iepProgram" | "semester">;

// What the Plan IEP of the semester says about a week: whether the week was open for evidence, and whether a goal belongs to it.
export type PlanIepWeek = { open: boolean; holds: (shortGoalId: string | null) => boolean };

const ANY: PlanIepWeek = { open: true, holds: () => true };

const shortIdsOf = (content: unknown) => new Set((content as IepProgramSections)[IepProgramSection.GOALS]?.goals.flatMap((goal) => goal.short_goals.map((short) => short.id as string)) ?? []);

// The weeks of a plan of a year follow the Plan IEP of their semester: they open in the week it was first approved, and take its short term
// goals only. A plan of a month, and a day no semester holds, wait for nothing.
export async function planIepWeeksOf(db: Db, planId: string): Promise<(start: string, end: string) => PlanIepWeek> {
  const plan = await db.iepPlan.findUnique({ where: { id: planId }, select: { student_id: true, academic_year_id: true } });
  if (!plan?.academic_year_id) return () => ANY;
  const semesters = await db.semester.findMany({ where: { academic_year_id: plan.academic_year_id }, select: { id: true, start_date: true, end_date: true } });
  const programs = await db.iepProgram.findMany({
    where: { student_id: plan.student_id, semester: { academic_year_id: plan.academic_year_id } },
    select: { semester_id: true, content: true, approved_at: true, changes: { where: { action: "APPROVED" }, orderBy: { created_at: "asc" }, take: 1, select: { created_at: true } } },
  });
  const bySemester = new Map(
    programs.map((program) => {
      const approved = program.changes[0]?.created_at ?? program.approved_at;
      return [program.semester_id, { opened: approved ? todayIn(SCHOOL_TIME_ZONE, approved) : null, shorts: shortIdsOf(program.content) }] as const;
    }),
  );
  return (start, end) => {
    const day = parseIsoDate(start);
    const semester = semesters.find((item) => item.start_date <= day && day <= item.end_date);
    if (!semester) return ANY;
    const program = bySemester.get(semester.id);
    return { open: Boolean(program?.opened && program.opened <= end), holds: (id) => id === null || (program?.shorts.has(id) ?? false) };
  };
}
