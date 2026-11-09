import { describe, expect, it } from "vitest";
import { ClassText, IepFormText, IepStepText, IepTabLabel, IepOutstandingHint, IepOutstandingLabel } from "#lib/constants/copy.ts";
import { IepGoalStatus, IepOutstanding, IepPlanStatus } from "#lib/constants/iep.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { IEP_COLUMNS, IepStepKey, activeStepHref, emptyGoalForm, goalFormErrors, goalFormOf, hasGoalFormErrors, iepCell, iepNextStep, iepSteps, outstandingItems, toGoalBody, type GoalForm } from "#lib/utils/iep.ts";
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

describe("the steps of a student", () => {
  const base = `/iep/students/${IEP_STUDENT_ID}`;
  const states = (status: IepPlanStatus, weeks: number | null) => iepSteps(IEP_STUDENT_ID, status, weeks).map((step) => [step.label, step.state]);

  it("always has the three steps, and locks evidence and reports with the reason until the plan is ready", () => {
    expect(states(IepPlanStatus.NOT_STARTED, null)).toEqual([[IepTabLabel.PLAN, "todo"], [IepTabLabel.EVIDENCE, "locked"], [IepTabLabel.REPORTS, "locked"]]);
    expect(states(IepPlanStatus.DRAFT, 3)).toEqual([[IepTabLabel.PLAN, "todo"], [IepTabLabel.EVIDENCE, "locked"], [IepTabLabel.REPORTS, "locked"]]);
    expect(iepSteps(IEP_STUDENT_ID, IepPlanStatus.DRAFT, null).filter((step) => step.reason).map((step) => step.reason)).toEqual([IepStepText.LOCKED_PLAN, IepStepText.LOCKED_PLAN]);
  });

  it("opens evidence and reports with a ready plan, and marks evidence done once a week was submitted", () => {
    expect(states(IepPlanStatus.READY, 0)).toEqual([[IepTabLabel.PLAN, "done"], [IepTabLabel.EVIDENCE, "todo"], [IepTabLabel.REPORTS, "todo"]]);
    expect(states(IepPlanStatus.READY, null)[1]).toEqual([IepTabLabel.EVIDENCE, "todo"]);
    expect(states(IepPlanStatus.READY, 2)[1]).toEqual([IepTabLabel.EVIDENCE, "done"]);
  });

  it("marks reports done once one was made, approved or not", () => {
    expect(iepSteps(IEP_STUDENT_ID, IepPlanStatus.READY, 2, 0)[2]!.state).toBe("todo");
    expect(iepSteps(IEP_STUDENT_ID, IepPlanStatus.READY, 2, null)[2]!.state).toBe("todo");
    expect(iepSteps(IEP_STUDENT_ID, IepPlanStatus.READY, 2, 1)[2]!.state).toBe("done");
    expect(iepSteps(IEP_STUDENT_ID, IepPlanStatus.DRAFT, 0, 4)[2]!.state).toBe("locked");
  });

  it("lights the step whose address holds the page, the longest one when several do", () => {
    const steps = iepSteps(IEP_STUDENT_ID, IepPlanStatus.READY, 1);

    expect(activeStepHref(base, steps)).toBe(base);
    expect(activeStepHref(`${base}/evidence`, steps)).toBe(`${base}/evidence`);
    expect(activeStepHref(`${base}/reports/abc`, steps)).toBe(`${base}/reports`);
    expect(activeStepHref("/iep", steps)).toBeUndefined();
    expect(activeStepHref(`${base}/reportsx`, steps)).toBe(base);
  });
});

describe("what to do next", () => {
  const owned = iepGoal();
  const unowned = iepGoal({ current: iepVersion({ owners: [] }) });
  const design = (over: Parameters<typeof iepDesign>[0] = {}) => iepDesign({ can_manage: true, goals: [owned], ...over });
  const next = (key: IepStepKey, d = design(), weeks: number | null = null) => iepNextStep(key, d, weeks);

  it("walks a plan from no goal to ready", () => {
    expect(next(IepStepKey.PLAN, design({ plan_status: IepPlanStatus.NOT_STARTED, goals: [] }))?.message).toBe(IepStepText.ADD_GOAL);
    expect(next(IepStepKey.PLAN, design({ plan_status: IepPlanStatus.DRAFT, goals: [iepGoal({ status: IepGoalStatus.ACHIEVED })] }))?.message).toBe(IepStepText.ALL_ACHIEVED);
    expect(next(IepStepKey.PLAN, design({ plan_status: IepPlanStatus.DRAFT, goals: [unowned] }))?.message).toBe(IepStepText.ASSIGN_OWNER);
    expect(next(IepStepKey.PLAN, design({ plan_status: IepPlanStatus.DRAFT }))?.message).toBe(IepStepText.MARK_READY);
    expect(next(IepStepKey.PLAN, design({ plan_status: IepPlanStatus.DRAFT, can_manage: false }))?.message).toBe(IepStepText.ASK_COORDINATOR);
  });

  it("points a ready plan to evidence, and evidence to reports once a week was submitted", () => {
    const ready = design({ plan_status: IepPlanStatus.READY });

    expect(next(IepStepKey.PLAN, ready, 0)).toEqual({ message: IepStepText.NEXT_EVIDENCE, link: { label: IepTabLabel.EVIDENCE, href: `/iep/students/${IEP_STUDENT_ID}/evidence` } });
    expect(next(IepStepKey.PLAN, ready, 2)?.link?.label).toBe(IepTabLabel.REPORTS);
    expect(next(IepStepKey.EVIDENCE, ready, 0)?.message).toBe(IepStepText.EVIDENCE_FIRST);
    expect(next(IepStepKey.EVIDENCE, ready, 2)?.link?.label).toBe(IepTabLabel.REPORTS);
    expect(next(IepStepKey.EVIDENCE, ready, null)).toBeNull();
  });

  it("tells reports there is no evidence yet, and says nothing when it does not know", () => {
    const ready = design({ plan_status: IepPlanStatus.READY });

    expect(next(IepStepKey.REPORTS, ready, 0)).toEqual({ message: IepStepText.REPORTS_NEED_EVIDENCE, link: { label: IepTabLabel.EVIDENCE, href: `/iep/students/${IEP_STUDENT_ID}/evidence` } });
    expect(next(IepStepKey.REPORTS, ready, 1)).toBeNull();
    expect(next(IepStepKey.REPORTS, ready, null)).toBeNull();
    expect(next(IepStepKey.EVIDENCE, design({ plan_status: IepPlanStatus.DRAFT }), 0)).toBeNull();
  });
});
