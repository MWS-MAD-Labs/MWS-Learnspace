import { describe, expect, it } from "vitest";
import { ClassText, IepFormText, IepStepText, IepOutstandingHint, IepOutstandingLabel } from "#lib/constants/copy.ts";
import { IepGoalStatus, IepOutstanding, IepPlanStatus } from "#lib/constants/iep.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { currentWeekItem } from "#lib/utils/iep-evidence.ts";
import { IEP_COLUMNS, emptyGoalForm, goalFormErrors, goalFormOf, hasGoalFormErrors, iepCell, iepNextStep, isInnerIepPage, outstandingItems, toGoalBody, type GoalForm } from "#lib/utils/iep.ts";
import { IEP_STUDENT_ID, iepDesign, iepGoal, iepStudent, iepVersion, TEACHER } from "./iep-fixtures.ts";

const complete = (overrides: Partial<GoalForm> = {}): GoalForm => ({ ...emptyGoalForm("2026-11-05"), goal_text: "Goal", strategy_support: "Strategy", success_criteria: "Criteria", ...overrides });

describe("the IEP table", () => {
  it("has one column for each value, and open items and owners are their own columns", () => {
    expect(IEP_COLUMNS.map((column) => column.label)).toEqual(["Student", "Class", "Needs", "SE Teacher", "Status", "Active Goals", "Responsible", "Open Items", "Updated"]);
  });

  it("gives the plain cells one value each", () => {
    const item = iepStudent();

    expect(iepCell(item, "class")).toBe("Grade 1 Alpha");
    expect(iepCell(item, "goals")).toBe("1");
    expect(iepCell(item, "updated")).toMatch(/2026/);
    expect(iepCell(iepStudent({ class: null, updated_at: null }), "class")).toBe(ClassText.EMPTY_VALUE);
    expect(iepCell(iepStudent({ updated_at: null }), "updated")).toBe(ClassText.EMPTY_VALUE);
  });

  it("turns open items into a title with a line of explanation each", () => {
    expect(outstandingItems([IepOutstanding.NO_SUPPORT_TEACHER, IepOutstanding.GOAL_WITHOUT_OWNER, IepOutstanding.NOT_READY])).toEqual([
      { label: IepOutstandingLabel.NO_SUPPORT_TEACHER, hint: IepOutstandingHint.NO_SUPPORT_TEACHER },
      { label: IepOutstandingLabel.GOAL_WITHOUT_OWNER, hint: IepOutstandingHint.GOAL_WITHOUT_OWNER },
      { label: IepOutstandingLabel.NOT_READY, hint: IepOutstandingHint.NOT_READY },
    ]);
  });
});

describe("the goal form", () => {
  it("starts empty, with today as the start, and asks for the three texts", () => {
    const errors = goalFormErrors(emptyGoalForm("2026-11-05"));

    expect(errors).toEqual({ goal_text: IepFormText.GOAL_REQUIRED, strategy_support: IepFormText.STRATEGY_REQUIRED, success_criteria: IepFormText.CRITERIA_REQUIRED });
    expect(emptyGoalForm("2026-11-05")).toMatchObject({ effective_from: "2026-11-05", effective_to: "", owner_person_ids: [] });
  });

  it("accepts a complete form, with an open end or the same day for both", () => {
    expect(hasGoalFormErrors(goalFormErrors(complete()))).toBe(false);
    expect(hasGoalFormErrors(goalFormErrors(complete({ effective_to: "2026-11-05" })))).toBe(false);
  });

  it.each([
    ["a blank goal", { goal_text: "   " }, "goal_text"],
    ["a goal over the limit", { goal_text: "g".repeat(LIMITS.IEP_TEXT_MAX + 1) }, "goal_text"],
    ["a strategy over the limit", { strategy_support: "s".repeat(LIMITS.IEP_TEXT_MAX + 1) }, "strategy_support"],
    ["criteria over the limit", { success_criteria: "c".repeat(LIMITS.IEP_TEXT_MAX + 1) }, "success_criteria"],
    ["no start", { effective_from: "" }, "effective_from"],
    ["an end before the start", { effective_from: "2026-11-05", effective_to: "2026-11-04" }, "effective_to"],
  ])("refuses %s", (_label, change, field) => {
    expect(goalFormErrors(complete(change))).toHaveProperty(field);
  });

  it("builds the body with trimmed texts, an empty end as null, and the chosen teachers", () => {
    const body = toGoalBody(complete({ goal_text: "  Goal  ", owner_person_ids: [TEACHER.person_id] }));

    expect(body).toEqual({
      goal_text: "Goal",
      strategy_support: "Strategy",
      success_criteria: "Criteria",
      effective_from: "2026-11-05",
      effective_to: null,
      owner_person_ids: [TEACHER.person_id],
    });
  });

  it("makes the form of a goal as it stands now, to write the next version from", () => {
    const goal = iepGoal({ current: iepVersion({ version: 3, goal_text: "Now", effective_to: "2027-06-30", owners: [TEACHER] }) });

    expect(goalFormOf(goal)).toEqual({
      goal_text: "Now",
      strategy_support: "Picture cards at the door",
      success_criteria: "Three greetings a day for two weeks",
      effective_from: "2026-08-03",
      effective_to: "2027-06-30",
      owner_person_ids: [TEACHER.person_id],
    });
  });
});

describe("what to do next on the plan", () => {
  const owned = iepGoal();
  const unowned = iepGoal({ current: iepVersion({ owners: [] }) });
  const next = (over: Parameters<typeof iepDesign>[0] = {}) => iepNextStep(iepDesign({ can_manage: true, goals: [owned], plan_status: IepPlanStatus.DRAFT, ...over }))?.message;

  it("walks a plan from no goal to ready", () => {
    expect(next({ plan_status: IepPlanStatus.NOT_STARTED, goals: [] })).toBe(IepStepText.ADD_GOAL);
    expect(next({ goals: [iepGoal({ status: IepGoalStatus.ACHIEVED })] })).toBe(IepStepText.ALL_ACHIEVED);
    expect(next({ goals: [unowned] })).toBe(IepStepText.ASSIGN_OWNER);
    expect(next()).toBe(IepStepText.MARK_READY);
    expect(next({ can_manage: false })).toBe(IepStepText.ASK_COORDINATOR);
  });

  it("says nothing for a ready plan, because the cards for the week and the reports say what comes next", () => {
    expect(next({ plan_status: IepPlanStatus.READY })).toBeUndefined();
  });
});

describe("the pages of a student", () => {
  const base = `/iep/students/${IEP_STUDENT_ID}`;

  it("tells the overview from the pages under it", () => {
    expect(isInnerIepPage(base, IEP_STUDENT_ID)).toBe(false);
    expect(isInnerIepPage(`${base}/evidence`, IEP_STUDENT_ID)).toBe(true);
    expect(isInnerIepPage(`${base}/reports/abc`, IEP_STUDENT_ID)).toBe(true);
    expect(isInnerIepPage("/iep", IEP_STUDENT_ID)).toBe(false);
  });
});

describe("this week", () => {
  const weeks = [{ week_starting: "2026-10-26" }, { week_starting: "2026-11-02" }];

  it("finds the evidence of the week of today, when there is any", () => {
    expect(currentWeekItem(weeks, "2026-11-05")).toBe(weeks[1]);
    expect(currentWeekItem(weeks, "2026-11-02")).toBe(weeks[1]);
    expect(currentWeekItem(weeks, "2026-11-09")).toBeNull();
    expect(currentWeekItem([], "2026-11-05")).toBeNull();
  });
});
