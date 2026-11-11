import { describe, expect, it } from "vitest";
import { ClassText, IepFormText, IepListText, IepStepText, IepTabLabel, IepOutstandingHint, IepOutstandingLabel } from "#lib/constants/copy.ts";
import { ALL_GOAL_STATUSES, IepGoalStatus, IepOutstanding, IepPlanStatus, IepQueue } from "#lib/constants/iep.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { BadgeTone } from "#lib/constants/ui.ts";
import { currentWeekItem } from "#lib/utils/iep-evidence.ts";
import { IEP_COLUMNS, canResolveNote, canWithdrawNote, defaultGoalEnd, iepListStatus, iepQueueTabs, notesOf, goalEnded, goalPeriodLabel, iepColumns, emptyGoalForm, goalFormErrors, goalFormOf, hasGoalFormErrors, iepCell, activeTabHref, iepBackTarget, iepNextStep, iepStudentTabs, needsReadyPlan, outstandingItems, toGoalBody, visibleGoals, type GoalForm } from "#lib/utils/iep.ts";
import type { IepNote } from "#lib/validation/iep.ts";
import { IEP_STUDENT_ID, iepDesign, iepGoal, iepStudent, iepVersion, TEACHER } from "./iep-fixtures.ts";

const complete = (overrides: Partial<GoalForm> = {}): GoalForm => ({ ...emptyGoalForm("2026-11-05"), goal_points: ["Goal"], strategy_points: ["Strategy"], criteria_points: ["Criteria"], ...overrides });

describe("iepBackTarget", () => {
  const STUDENT = "464ab1ec-b1f3-404d-a55d-d928fa82b31d";
  const here = `/iep/students/${STUDENT}/reports/r1`;

  it("returns the page before it, with its filters, when it belongs to the same student", () => {
    expect(iepBackTarget({ pathname: `/iep/students/${STUDENT}/reports`, search: "?report_type=MONTHLY" }, here, STUDENT)).toBe(`/iep/students/${STUDENT}/reports?report_type=MONTHLY`);
    expect(iepBackTarget({ pathname: `/iep/students/${STUDENT}`, search: "" }, here, STUDENT)).toBe(`/iep/students/${STUDENT}`);
  });

  it("returns the list of students for no page before, another student, the list, or the same page", () => {
    expect(iepBackTarget(null, here, STUDENT)).toBe("/iep");
    expect(iepBackTarget({ pathname: "/iep", search: "" }, here, STUDENT)).toBe("/iep");
    expect(iepBackTarget({ pathname: "/iep/students/other/plan", search: "" }, here, STUDENT)).toBe("/iep");
    expect(iepBackTarget({ pathname: `/iep/students/${STUDENT}2/plan`, search: "" }, here, STUDENT)).toBe("/iep");
    expect(iepBackTarget({ pathname: here, search: "" }, here, STUDENT)).toBe("/iep");
  });
});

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

    expect(errors).toEqual({ goal_points: IepFormText.GOAL_REQUIRED, strategy_points: IepFormText.STRATEGY_REQUIRED, criteria_points: IepFormText.CRITERIA_REQUIRED });
    expect(emptyGoalForm("2026-11-05")).toMatchObject({ effective_from: "2026-11-05", effective_to: "2026-11-11" });
  });

  it("runs a week from its start unless told otherwise, and never without an end", () => {
    expect(defaultGoalEnd("2026-11-05")).toBe("2026-11-11");
    expect(defaultGoalEnd("2026-12-28")).toBe("2027-01-03");
    expect(goalFormErrors(complete({ effective_to: "" }))).toEqual({ effective_to: IepFormText.TO_REQUIRED });
  });

  it("accepts a complete form, with the same day for both", () => {
    expect(hasGoalFormErrors(goalFormErrors(complete()))).toBe(false);
    expect(hasGoalFormErrors(goalFormErrors(complete({ effective_to: "2026-11-05" })))).toBe(false);
  });

  it.each([
    ["a blank goal point", { goal_points: ["   "] }, "goal_points"],
    ["no goal point", { goal_points: [] }, "goal_points"],
    ["a goal point over the limit", { goal_points: ["g".repeat(LIMITS.IEP_POINT_MAX + 1)] }, "goal_points"],
    ["a strategy point over the limit", { strategy_points: ["s".repeat(LIMITS.IEP_POINT_MAX + 1)] }, "strategy_points"],
    ["criteria with no point", { criteria_points: ["", " "] }, "criteria_points"],
    ["no start", { effective_from: "" }, "effective_from"],
    ["an end before the start", { effective_from: "2026-11-05", effective_to: "2026-11-04" }, "effective_to"],
  ])("refuses %s", (_label, change, field) => {
    expect(goalFormErrors(complete(change))).toHaveProperty(field);
  });

  it("builds the body with trimmed texts and the end, and no teachers, since the SE Teacher takes the goal", () => {
    const body = toGoalBody(complete({ goal_points: ["  Goal  ", "", "Second point"], strategy_points: ["Strategy", "  "] }));

    expect(body).toEqual({
      goal_points: ["Goal", "Second point"],
      strategy_points: ["Strategy"],
      criteria_points: ["Criteria"],
      effective_from: "2026-11-05",
      effective_to: "2026-11-11",
    });
  });

  it("makes the form of a goal as it stands now, to write the next version from", () => {
    const goal = iepGoal({ current: iepVersion({ version: 3, goal_points: ["Now", "And this"], effective_to: "2027-06-30", owners: [TEACHER] }) });

    expect(goalFormOf(goal, "2026-11-05")).toEqual({
      goal_points: ["Now", "And this"],
      strategy_points: ["Picture cards at the door"],
      criteria_points: ["Three greetings a day for two weeks"],
      effective_from: "2026-08-03",
      effective_to: "2027-06-30",
    });
  });
});

describe("goals of a plan", () => {
  const active = iepGoal();
  const achieved = iepGoal({ id: "6c2d0000-0000-4000-8000-000000000002", status: IepGoalStatus.ACHIEVED });

  it("gives a goal from before every goal had an end a week from today, or from its start when that is later", () => {
    const open = iepGoal({ current: iepVersion({ effective_from: "2026-08-03", effective_to: null }) });
    const future = iepGoal({ current: iepVersion({ effective_from: "2026-12-01", effective_to: null }) });

    expect(goalFormOf(open, "2026-11-05").effective_to).toBe("2026-11-11");
    expect(goalFormOf(future, "2026-11-05").effective_to).toBe("2026-12-07");
  });

  it("filters the goals by status, or shows them all", () => {
    expect(visibleGoals([active, achieved], ALL_GOAL_STATUSES)).toEqual([active, achieved]);
    expect(visibleGoals([active, achieved], IepGoalStatus.ACTIVE)).toEqual([active]);
    expect(visibleGoals([active, achieved], IepGoalStatus.ACHIEVED)).toEqual([achieved]);
  });

  it("says an active goal has ended once its last day is past, and not an achieved one or one with no end", () => {
    const ending = iepGoal({ current: iepVersion({ effective_to: "2026-11-04" }) });

    expect(goalEnded(ending, "2026-11-05")).toBe(true);
    expect(goalEnded(ending, "2026-11-04")).toBe(false);
    expect(goalEnded(iepGoal({ status: IepGoalStatus.ACHIEVED, current: iepVersion({ effective_to: "2026-11-04" }) }), "2026-11-05")).toBe(false);
    expect(goalEnded(iepGoal({ current: iepVersion({ effective_to: null }) }), "2026-11-05")).toBe(false);
  });

  it("writes the period of a goal, with the old open form for a goal with no end", () => {
    expect(goalPeriodLabel(iepGoal({ current: iepVersion({ effective_from: "2026-09-26", effective_to: "2026-10-02" }) }))).toBe("26 Sept to 2 Oct");
    expect(goalPeriodLabel(iepGoal({ current: iepVersion({ effective_from: "2026-09-26", effective_to: null }) }))).toBe("from 26 Sept, no end date");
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

describe("the columns of the student list", () => {
  it("adds Awaiting Review and Overdue after Status for a reviewer only", () => {
    expect(iepColumns(false)).toEqual(IEP_COLUMNS);
    expect(iepColumns(true).map((column) => column.label)).toEqual(["Student", "Class", "Needs", "SE Teacher", "Status", "Awaiting Review", "Overdue", "Active Goals", "Responsible", "Open Items", "Updated"]);
  });

  it("shows how many weeks are late in words, or a dash for none", () => {
    expect(iepCell(iepStudent({ overdue_weeks: 3 }), "overdue")).toBe("3 weeks late");
    expect(iepCell(iepStudent({ overdue_weeks: 1 }), "overdue")).toBe("1 week late");
    expect(iepCell(iepStudent({ overdue_weeks: 0 }), "overdue")).toBe(ClassText.EMPTY_VALUE);
  });

  it("shows the number of reports waiting, or a dash for none", () => {
    expect(iepCell(iepStudent({ awaiting_review: 3 }), "awaiting")).toBe("3");
    expect(iepCell(iepStudent({ awaiting_review: 0 }), "awaiting")).toBe(ClassText.EMPTY_VALUE);
  });
});

describe("the tabs of a student", () => {
  const base = `/iep/students/${IEP_STUDENT_ID}`;

  it("has Overview and Plan, and the weekly, monthly, semester and report tabs once the plan is ready", () => {
    expect(iepStudentTabs(IEP_STUDENT_ID, false).map((tab) => tab.label)).toEqual([IepTabLabel.OVERVIEW, IepTabLabel.PLAN]);
    expect(iepStudentTabs(IEP_STUDENT_ID, true).map((tab) => [tab.label, tab.href])).toEqual([
      [IepTabLabel.OVERVIEW, base],
      [IepTabLabel.PLAN, `${base}/plan`],
      [IepTabLabel.EVIDENCE, `${base}/evidence`],
      [IepTabLabel.MONTHLY, `${base}/monthly`],
      [IepTabLabel.SEMESTER, `${base}/semester`],
      [IepTabLabel.REPORTS, `${base}/reports`],
    ]);
  });

  it("lights the tab whose address holds the page, the longest one when several do", () => {
    const tabs = iepStudentTabs(IEP_STUDENT_ID, true);

    expect(activeTabHref(base, tabs)).toBe(base);
    expect(activeTabHref(`${base}/plan`, tabs)).toBe(`${base}/plan`);
    expect(activeTabHref(`${base}/reports/abc`, tabs)).toBe(`${base}/reports`);
    expect(activeTabHref("/iep", tabs)).toBeUndefined();
    expect(activeTabHref(`${base}/reportsx`, tabs)).toBe(base);
  });

  it("tells the pages that wait for a ready plan from the others", () => {
    expect(needsReadyPlan(`${base}/evidence`, IEP_STUDENT_ID)).toBe(true);
    expect(needsReadyPlan(`${base}/reports/abc`, IEP_STUDENT_ID)).toBe(true);
    expect(needsReadyPlan(`${base}/monthly`, IEP_STUDENT_ID)).toBe(true);
    expect(needsReadyPlan(`${base}/semester`, IEP_STUDENT_ID)).toBe(true);
    expect(needsReadyPlan(base, IEP_STUDENT_ID)).toBe(false);
    expect(needsReadyPlan(`${base}/plan`, IEP_STUDENT_ID)).toBe(false);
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

describe("the lists of the coordinator and the director", () => {
  const COUNTS = { all: 9, ready_to_mark: 2, reports_to_review: 1 };

  it("gives the coordinator three lists with their counts, and the director two, in that order", () => {
    expect(iepQueueTabs([Permission.IEP_READ, Permission.IEP_MANAGE], COUNTS)).toEqual([
      { value: IepQueue.ALL, label: IepListText.ALL_STUDENTS, count: 9 },
      { value: IepQueue.READY_TO_MARK, label: IepListText.READY_TO_MARK, count: 2 },
      { value: IepQueue.REPORTS_TO_REVIEW, label: IepListText.REPORTS_TO_REVIEW, count: 1 },
    ]);
    expect(iepQueueTabs([Permission.IEP_READ, Permission.IEP_APPROVE], COUNTS).map((tab) => tab.value)).toEqual([IepQueue.ALL, IepQueue.REPORTS_TO_REVIEW]);
  });

  it("gives the SE Teacher and a reader no lists, and counts nothing before the counts are known", () => {
    expect(iepQueueTabs([Permission.IEP_READ, Permission.IEP_WRITE], COUNTS)).toEqual([]);
    expect(iepQueueTabs([Permission.IEP_READ], COUNTS)).toEqual([]);
    expect(iepQueueTabs([Permission.IEP_MANAGE], null).map((tab) => tab.count)).toEqual([0, 0, 0]);
  });

  it("says Ready to Mark in the status of a draft that can be marked, and the state of the plan for every other", () => {
    expect(iepListStatus(iepStudent({ ready_to_mark: true }))).toEqual({ label: IepListText.READY_TO_MARK, tone: BadgeTone.PRIMARY });
    expect(iepListStatus(iepStudent({ plan_status: IepPlanStatus.DRAFT }))).toMatchObject({ label: "Draft", tone: BadgeTone.INFO });
    expect(iepListStatus(iepStudent({ plan_status: IepPlanStatus.READY }))).toMatchObject({ label: "Ready", tone: BadgeTone.SUCCESS });
  });

  it("gives the coordinator the action column and nobody else", () => {
    expect(iepColumns(true, true).at(-1)!.key).toBe("actions");
    expect(iepColumns(true, false).some((column) => column.key === "actions")).toBe(false);
    expect(iepColumns(false).some((column) => column.key === "actions")).toBe(false);
  });
});

describe("notes of the coordinator", () => {
  const note = (over: Partial<IepNote> = {}): IepNote => ({ id: "9b1e0000-0000-4000-8000-000000000001", goal_id: null, text: "Say it better", author: "boss@school.test", created_at: "2026-11-04T01:00:00.000Z", resolved_at: null, ...over });

  it("sorts the notes of the plan from those of a goal", () => {
    const all = [note({ id: "a" }), note({ id: "b", goal_id: "g1" }), note({ id: "c", goal_id: "g2" })];
    expect(notesOf(all, null).map((item) => item.id)).toEqual(["a"]);
    expect(notesOf(all, "g1").map((item) => item.id)).toEqual(["b"]);
  });

  it("lets the SE Teacher resolve an open note, and the coordinator who wrote it take it back", () => {
    expect(canResolveNote(note(), true)).toBe(true);
    expect(canResolveNote(note(), false)).toBe(false);
    expect(canResolveNote(note({ resolved_at: "2026-11-05T01:00:00.000Z" }), true)).toBe(false);
    expect(canWithdrawNote(note(), true, "boss@school.test")).toBe(true);
    expect(canWithdrawNote(note(), true, "another@school.test")).toBe(false);
    expect(canWithdrawNote(note(), false, "boss@school.test")).toBe(false);
    expect(canWithdrawNote(note({ resolved_at: "2026-11-05T01:00:00.000Z" }), true, "boss@school.test")).toBe(false);
    expect(canWithdrawNote(note(), true, undefined)).toBe(false);
  });

  it("tells the next step with open notes: the SE Teacher resolves them, the coordinator waits", () => {
    const open = iepDesign({ goals: [iepGoal()], open_note_count: 1 });
    expect(iepNextStep({ ...open, can_write: true, can_manage: false })?.message).toBe(IepStepText.RESOLVE_NOTES);
    expect(iepNextStep({ ...open, can_write: false, can_manage: true })?.message).toBe(IepStepText.WAIT_FOR_NOTES);
    expect(iepNextStep({ ...open, open_note_count: 0, can_write: false, can_manage: true })?.message).toBe(IepStepText.MARK_READY);
  });
});
