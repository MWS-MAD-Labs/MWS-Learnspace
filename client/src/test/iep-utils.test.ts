import { describe, expect, it } from "vitest";
import { ClassText, IepFormText, IepTabLabel, IepOutstandingHint, IepOutstandingLabel } from "#lib/constants/copy.ts";
import { IepOutstanding } from "#lib/constants/iep.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { IEP_COLUMNS, activeTabHref, emptyGoalForm, goalFormErrors, goalFormOf, hasGoalFormErrors, iepCell, iepStudentTabs, outstandingItems, toGoalBody, type GoalForm } from "#lib/utils/iep.ts";
import { IEP_STUDENT_ID, iepGoal, iepStudent, iepVersion, TEACHER } from "./iep-fixtures.ts";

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

describe("the tabs of a student", () => {
  it("has the plan alone until the IEP is ready, and then weekly evidence and reports too", () => {
    expect(iepStudentTabs(IEP_STUDENT_ID, false).map((tab) => tab.label)).toEqual([IepTabLabel.PLAN]);
    expect(iepStudentTabs(IEP_STUDENT_ID, true).map((tab) => tab.label)).toEqual([IepTabLabel.PLAN, IepTabLabel.EVIDENCE, IepTabLabel.REPORTS]);
  });

  it("lights the tab whose address holds the page, the longest one when several do", () => {
    const tabs = iepStudentTabs(IEP_STUDENT_ID, true);
    const base = `/iep/students/${IEP_STUDENT_ID}`;

    expect(activeTabHref(base, tabs)).toBe(base);
    expect(activeTabHref(`${base}/evidence`, tabs)).toBe(`${base}/evidence`);
    expect(activeTabHref(`${base}/reports/abc`, tabs)).toBe(`${base}/reports`);
    expect(activeTabHref("/iep", tabs)).toBeUndefined();
    expect(activeTabHref(`${base}/reportsx`, tabs)).toBe(base);
  });
});
