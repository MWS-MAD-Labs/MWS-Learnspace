import { fetchProgram, fetchPrograms } from "#lib/api/iep-program-api.ts";
import { LoadStatus } from "#lib/constants/academic.ts";
import type { IepProgram } from "#lib/validation/iep-program.ts";

// The short term goals of the IEP of the semester that holds the week of a plan, for choosing one to start a goal from.
export class ShortGoalPickerState {
  status = $state<LoadStatus>(LoadStatus.LOADING);
  program = $state<IepProgram | null>(null);
  query = $state("");

  // The long term goals, each with the short term goals that match what is typed; one that has none left is not listed.
  readonly groups = $derived.by(() => {
    const goals = this.program?.content.GOALS.goals ?? [];
    const words = this.query.trim().toLowerCase();
    const match = (...texts: string[]) => words === "" || texts.some((text) => text.toLowerCase().includes(words));
    return goals
      .map((goal) => ({ ...goal, short_goals: goal.short_goals.filter((short) => match(short.statement, goal.statement, goal.area, short.number)) }))
      .filter((goal) => goal.short_goals.length > 0);
  });
  // The number of a short term goal ("1.1") by its id, for a card to say where it comes from.
  readonly numbers = $derived(new Map((this.program?.content.GOALS.goals ?? []).flatMap((goal) => goal.short_goals.map((short) => [short.id, short.number] as const))));
  readonly hasShortGoals = $derived((this.program?.content.GOALS.goals ?? []).some((goal) => goal.short_goals.length > 0));

  constructor(
    readonly studentId: string,
    // The first day of the plan the goal is for.
    readonly week: () => string,
  ) {}

  async load() {
    this.status = LoadStatus.LOADING;
    const list = await fetchPrograms(this.studentId);
    if (list.status !== LoadStatus.OK) {
      this.status = list.status;
      return;
    }
    const week = this.week();
    // The semester that holds the week; the list comes newest first.
    const found = list.data.items.find((item) => item.semester.start_date <= week && week <= item.semester.end_date);
    if (!found) {
      this.program = null;
      this.status = LoadStatus.OK;
      return;
    }
    const program = await fetchProgram(found.id);
    if (program.status !== LoadStatus.OK) {
      this.status = program.status;
      return;
    }
    this.program = program.data;
    this.status = LoadStatus.OK;
  }
}
