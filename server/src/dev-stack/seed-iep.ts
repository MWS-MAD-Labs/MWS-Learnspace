import { IepProgramSection } from "../constants/iep-program";
import type { AuthPrincipal } from "../model/auth-model";
import { MONTHS, named, NOTES, OUTCOMES, STATEMENT, STRATEGY, type Skill } from "./iep-sample";
import { approvedWeek, approvePlanIep, draftWeek, goalsByStatement, nameOf, samplePlanIep, semesterOn, weeksOf, writePlanIep, yearPlanOf } from "./iep-seed-flow";

type Args = { today: string; studentId: string; teacher: AuthPrincipal; coordinator: AuthPrincipal };

const PAST_WEEKS = 4;
// The two goals the weeks work on, with their score in each past week and the week that runs now. The second is reached in the third week.
const WORK: { skill: Skill; scores: (number | null)[] }[] = [
  { skill: "read", scores: [2, 3, 3, 4, 4] },
  { skill: "focus", scores: [3, 4, 5, null, null] },
];

// A student with an approved Plan IEP, the last four weeks before this one written and approved (the monthly, mid semester and semester
// reports are made from them), and a draft of evidence for the week that runs now. Between two semesters no week runs, so there is no draft.
export async function seedIep({ today, studentId, teacher, coordinator }: Args): Promise<{ evidenceWeeks: number; reports: number }> {
  const semester = await semesterOn(today);
  const plan = await yearPlanOf(studentId, semester, today);
  const begun = await weeksOf(semester, plan, today);
  const running = begun.find((week) => week.end >= today);
  const past = begun.filter((week) => week !== running).slice(-PAST_WEEKS);
  const opened = past[0] ?? running;
  if (!opened) return { evidenceWeeks: 0, reports: 0 };

  const name = await nameOf(studentId);
  const program = await writePlanIep({ studentId, semester, content: await samplePlanIep(name, undefined, studentId), teacher });
  await approvePlanIep({ program, openedOn: opened.start, parent: `Ibu ${name}`, teacher, coordinator });
  const goalIds = await goalsByStatement(plan.id, program.id, teacher);

  const workOf = (index: number) =>
    WORK.flatMap(({ skill, scores }) => {
      const score = scores[index] ?? null;
      if (score === null) return [];
      return [{ goalId: goalIds.get(named(STATEMENT[skill][0]!, name))!, score, reached: score === 5, strategy: STRATEGY[skill][0]!, outcome: named(OUTCOMES[skill][score - 1]!, name) }];
    });
  const words = (index: number) => named(NOTES[index % NOTES.length]!, name);
  // The words of the second month name no month, so they fit any.
  const month = named(MONTHS[1]!, name);
  for (const [index, week] of past.entries()) await approvedWeek({ planId: plan.id, week, work: workOf(index), words: words(index), month, photo: index, teacher, coordinator });
  if (running) await draftWeek({ planId: plan.id, week: running, work: workOf(past.length), words: words(past.length), month, teacher });
  return { evidenceWeeks: past.length + (running ? 1 : 0), reports: past.length };
}

// A student whose Plan IEP is still being written: the schedule, the measures and the part of the family are left to fill.
export async function seedPlanIepDraft({ today, studentId, teacher }: Pick<Args, "today" | "studentId" | "teacher">): Promise<void> {
  const semester = await semesterOn(today);
  await yearPlanOf(studentId, semester, today);
  await writePlanIep({ studentId, semester, content: await samplePlanIep(await nameOf(studentId), undefined, studentId), teacher, leave: [IepProgramSection.SCHEDULE, IepProgramSection.MEASURES, IepProgramSection.HOME] });
}
