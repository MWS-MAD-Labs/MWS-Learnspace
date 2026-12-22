import { describe, expect, it } from "vitest";
import { ClassText, IepFormText, IepOverviewStep, IepListText, IepPlanText, IepStepText, IepTabLabel, IepOutstandingHint, IepOutstandingLabel } from "#lib/constants/copy.ts";
import { ALL_GOAL_STATUSES, IepEvidenceState, IepGoalStatus, IepOutstanding, IepPlanStatus, IepQueue, IepReportType } from "#lib/constants/iep.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { BadgeTone } from "#lib/constants/ui.ts";
import { currentWeekItem } from "#lib/utils/iep-evidence.ts";
import { IEP_COLUMNS, canResolveNote, canWithdrawNote, iepListStatus, iepQueueTabs, notesOf, iepColumns, emptyGoalForm, goalFormAddress, goalFormErrors, goalFormOfShortGoal, goalFormOf, hasGoalFormErrors, iepCell, activeTabHref, iepBackTarget, iepNextStep, iepStudentTabs, iepPlanRoute, leavesForPlan, planChipLabel, planMonths, pickerChipLabel, pickerChipTitle, planPeriodLabel, planMonthName, planHolding, planWeekOf, planWeekEnd, waitingPlanLabel, weekOfSearch, weeksOfMonth, withWeek, outstandingItems, toGoalBody, visibleGoals, hasBothGoalStatuses, readyBlock, overviewNext, onWeekPage, onPlanPage, onReportPage, onPrintPage, weekReportTarget, reportHomeRoute, defaultPlanWeek, iepJourney, JourneyState, type GoalForm } from "#lib/utils/iep.ts";
import { iepMidSemesterRoute, iepMonthlyRoute, iepPlanIepRoute, iepProgramRoute, iepWeeklyRoute } from "#lib/constants/routes.ts";
import type { IepNote } from "#lib/validation/iep.ts";
import { IEP_STUDENT_ID, iepDesign, iepGoal, iepPlanInfo, iepStudent, iepVersion, TEACHER } from "./iep-fixtures.ts";

const complete = (overrides: Partial<GoalForm> = {}): GoalForm => ({ ...emptyGoalForm(), goal_points: ["Goal"], strategy_points: ["Strategy"], ...overrides });

describe("iepBackTarget", () => {
  const STUDENT = "464ab1ec-b1f3-404d-a55d-d928fa82b31d";
  const here = `/iep/students/${STUDENT}/reports/r1`;

  it("returns the page before it, with its filters, when it belongs to the same student", () => {
    expect(iepBackTarget({ pathname: `/iep/students/${STUDENT}/reports`, search: "?report_type=PLAN" }, here, STUDENT)).toBe(`/iep/students/${STUDENT}/reports?report_type=PLAN`);
    expect(iepBackTarget({ pathname: `/iep/students/${STUDENT}`, search: "" }, here, STUDENT)).toBe(`/iep/students/${STUDENT}`);
  });

  it("returns the list of students for no page before, another student, the list, or the same page", () => {
    expect(iepBackTarget(null, here, STUDENT)).toBe("/iep/students");
    expect(iepBackTarget({ pathname: "/iep", search: "" }, here, STUDENT)).toBe("/iep/students");
    expect(iepBackTarget({ pathname: "/iep/students/other/plan", search: "" }, here, STUDENT)).toBe("/iep/students");
    expect(iepBackTarget({ pathname: `/iep/students/${STUDENT}2/plan`, search: "" }, here, STUDENT)).toBe("/iep/students");
    expect(iepBackTarget({ pathname: here, search: "" }, here, STUDENT)).toBe("/iep/students");
  });
});

describe("the IEP table", () => {
  it("has one column for each value, and open items are their own column", () => {
    expect(IEP_COLUMNS.map((column) => column.label)).toEqual(["Student", "NIS", "Class", "Needs", "SE Teacher", "Status", "Active Goals", "Open Items"]);
  });

  it("gives the plain cells one value each", () => {
    const item = iepStudent();

    expect(iepCell(item, "class")).toBe("Grade 1 Alpha");
    expect(iepCell(item, "goals")).toBe("1");
    expect(iepCell(iepStudent({ class: null, updated_at: null }), "class")).toBe(ClassText.EMPTY_VALUE);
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
  it("starts empty and asks for the two texts", () => {
    const errors = goalFormErrors(emptyGoalForm());

    expect(errors).toEqual({ goal_points: IepFormText.GOAL_REQUIRED, strategy_points: IepFormText.STRATEGY_REQUIRED });
  });

  it("accepts a complete form", () => {
    expect(hasGoalFormErrors(goalFormErrors(complete()))).toBe(false);
  });

  it.each([
    ["a blank goal point", { goal_points: ["   "] }, "goal_points"],
    ["no goal point", { goal_points: [] }, "goal_points"],
    ["a goal point over the limit", { goal_points: ["g".repeat(LIMITS.IEP_GOAL_POINT_MAX + 1)] }, "goal_points"],
    ["a strategy point over the limit", { strategy_points: ["s".repeat(LIMITS.IEP_GOAL_POINT_MAX + 1)] }, "strategy_points"],
    ["goal points that together do not fit the column", { goal_points: ["g".repeat(900), "g".repeat(900), "g".repeat(900)] }, "goal_points"],
    ["strategy points that together do not fit the column", { strategy_points: ["s".repeat(900), "s".repeat(900), "s".repeat(900)] }, "strategy_points"],
  ])("refuses %s", (_label, change, field) => {
    expect(goalFormErrors(complete(change))).toHaveProperty(field);
  });

  it("takes a point of a thousand letters, and points that fill the column to the last letter", () => {
    expect(hasGoalFormErrors(goalFormErrors(complete({ goal_points: ["g".repeat(LIMITS.IEP_GOAL_POINT_MAX)] })))).toBe(false);
    // 1000 + 1 for the line break + 999 = 2000.
    expect(hasGoalFormErrors(goalFormErrors(complete({ goal_points: ["g".repeat(1000), "g".repeat(999)] })))).toBe(false);
    expect(hasGoalFormErrors(goalFormErrors(complete({ goal_points: ["g".repeat(1000), "g".repeat(1000)] })))).toBe(true);
  });

  it("builds the body with trimmed texts, and no teachers, since the SE Teacher takes the goal", () => {
    const body = toGoalBody(complete({ goal_points: ["  Goal  ", "", "Second point"], strategy_points: ["Strategy", "  "] }));

    expect(body).toEqual({
      goal_points: ["Goal", "Second point"],
      strategy_points: ["Strategy"],
      short_goal_id: null,
      baseline_score: null,
      baseline_response: null,
    });
  });

  it("sends a baseline when one is written, and none when it is left out", () => {
    expect(toGoalBody(complete({ baseline_score: 3, baseline_response: "  Needs a reminder  " }))).toMatchObject({ baseline_score: 3, baseline_response: "Needs a reminder" });
    expect(toGoalBody(complete({ baseline_response: "   " }))).toMatchObject({ baseline_score: null, baseline_response: null });
  });

  it("reads the baseline of the version a goal stands on into its form", () => {
    const form = goalFormOf(iepGoal({ current: iepVersion({ baseline_score: 2, baseline_response: "Waited for help" }) }));
    expect(form).toMatchObject({ baseline_score: 2, baseline_response: "Waited for help" });
  });

  it("makes the form of a goal as it stands now, to write the next version from", () => {
    const goal = iepGoal({ current: iepVersion({ version: 3, goal_points: ["Now", "And this"], owners: [TEACHER] }) });

    expect(goalFormOf(goal)).toEqual({
      goal_points: ["Now", "And this"],
      strategy_points: ["Picture cards at the door"],
      short_goal_id: null,
      baseline_score: null,
      baseline_response: "",
    });
    expect(goalFormOf(iepGoal({ current: iepVersion({ short_goal: { id: "e4d40000-0000-4000-8000-000000000001", number: "1.1" } }) })).short_goal_id).toBe("e4d40000-0000-4000-8000-000000000001");
  });

  it("starts a goal from a short term goal: its words are the goal, each strategy a point, and the link is kept", () => {
    const form = goalFormOfShortGoal({ id: "e4d40000-0000-4000-8000-000000000001", statement: "Follows steps\nin a group", strategies: [{ title: "Self-Monitoring", description: "A checklist." }, { title: "Visual Supports", description: "Short steps." }] });

    expect(form).toEqual({ goal_points: ["Follows steps", "in a group"], strategy_points: ["Self-Monitoring: A checklist.", "Visual Supports: Short steps."], short_goal_id: "e4d40000-0000-4000-8000-000000000001", baseline_score: null, baseline_response: "" });
    expect(toGoalBody(form).short_goal_id).toBe("e4d40000-0000-4000-8000-000000000001");
  });

  it("leaves a box to write a strategy in when the short term goal has none yet", () => {
    expect(goalFormOfShortGoal({ id: "e4d40000-0000-4000-8000-000000000002", statement: "Keeps focus", strategies: [] }).strategy_points).toEqual([""]);
  });

  it("names the page where a goal is written, with the week and the goal in the address", () => {
    expect(goalFormAddress(IEP_STUDENT_ID, null, null)).toBe(`/iep/plan/${IEP_STUDENT_ID}/goal`);
    expect(goalFormAddress(IEP_STUDENT_ID, "2026-11-09", null)).toBe(`/iep/plan/${IEP_STUDENT_ID}/goal?week=2026-11-09`);
    expect(goalFormAddress(IEP_STUDENT_ID, "2026-11-09", "abc")).toBe(`/iep/plan/${IEP_STUDENT_ID}/goal?week=2026-11-09&goal=abc`);
  });
});

describe("goals of a plan", () => {
  const active = iepGoal();
  const achieved = iepGoal({ id: "6c2d0000-0000-4000-8000-000000000002", status: IepGoalStatus.ACHIEVED });

  it("filters the goals by status, or shows them all", () => {
    expect(visibleGoals([active, achieved], ALL_GOAL_STATUSES)).toEqual([active, achieved]);
    expect(visibleGoals([active, achieved], IepGoalStatus.ACTIVE)).toEqual([active]);
    expect(visibleGoals([active, achieved], IepGoalStatus.ACHIEVED)).toEqual([achieved]);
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
    expect(iepColumns(true).map((column) => column.label)).toEqual(["Student", "NIS", "Class", "Needs", "SE Teacher", "Status", "Awaiting Review", "Overdue", "Active Goals", "Open Items"]);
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

  it("has the Plan IEP first, then the overview, the plan, the weeks, the months, the mid semester and the semester at the right, whether or not the plan is ready", () => {
    expect(iepStudentTabs(IEP_STUDENT_ID).map((tab) => [tab.label, tab.href])).toEqual([
      [IepTabLabel.PLAN_IEP, iepPlanIepRoute(IEP_STUDENT_ID)],
      [IepTabLabel.OVERVIEW, base],
      [IepTabLabel.PLAN, `${iepPlanRoute(IEP_STUDENT_ID)}`],
      [IepTabLabel.WEEKLY, `${iepWeeklyRoute(IEP_STUDENT_ID)}`],
      [IepTabLabel.MONTHLY, `${iepMonthlyRoute(IEP_STUDENT_ID)}`],
      [IepTabLabel.MID_SEMESTER, `${iepMidSemesterRoute(IEP_STUDENT_ID)}`],
      [IepTabLabel.PROGRAM, `${iepProgramRoute(IEP_STUDENT_ID)}`],
    ]);
  });

  it("lights the tab whose address holds the page, the longest one when several do", () => {
    const tabs = iepStudentTabs(IEP_STUDENT_ID);

    expect(activeTabHref(base, tabs, IEP_STUDENT_ID)).toBe(base);
    expect(activeTabHref(`${iepWeeklyRoute(IEP_STUDENT_ID)}`, tabs, IEP_STUDENT_ID)).toBe(`${iepWeeklyRoute(IEP_STUDENT_ID)}`);
    expect(activeTabHref(`${iepProgramRoute(IEP_STUDENT_ID)}`, tabs, IEP_STUDENT_ID)).toBe(`${iepProgramRoute(IEP_STUDENT_ID)}`);
    expect(activeTabHref(`${iepMonthlyRoute(IEP_STUDENT_ID)}/2026-11`, tabs, IEP_STUDENT_ID)).toBe(`${iepMonthlyRoute(IEP_STUDENT_ID)}`);
    // A report belongs to the months and the evidence to the weeks; the plan and the page of a goal are the plan.
    expect(activeTabHref(`${base}/reports/abc`, tabs, IEP_STUDENT_ID, IepReportType.WEEKLY)).toBe(`${iepWeeklyRoute(IEP_STUDENT_ID)}`);
    expect(activeTabHref(`${base}/reports/abc`, tabs, IEP_STUDENT_ID, IepReportType.MONTHLY)).toBe(`${iepMonthlyRoute(IEP_STUDENT_ID)}`);
    expect(activeTabHref(`${base}/reports/abc`, tabs, IEP_STUDENT_ID, IepReportType.MID_SEMESTER)).toBe(`${iepMidSemesterRoute(IEP_STUDENT_ID)}`);
    expect(activeTabHref(`${base}/reports/abc/view`, tabs, IEP_STUDENT_ID, IepReportType.SEMESTER)).toBe(`${iepProgramRoute(IEP_STUDENT_ID)}`);
    // Until the type is read no tab is held, not the overview every address starts with.
    expect(activeTabHref(`${base}/reports/abc`, tabs, IEP_STUDENT_ID)).toBeUndefined();
    expect(activeTabHref(`${iepPlanRoute(IEP_STUDENT_ID)}/goal`, tabs, IEP_STUDENT_ID)).toBe(`${iepPlanRoute(IEP_STUDENT_ID)}`);
    expect(activeTabHref(`${iepWeeklyRoute(IEP_STUDENT_ID)}`, tabs, IEP_STUDENT_ID)).toBe(`${iepWeeklyRoute(IEP_STUDENT_ID)}`);
    expect(activeTabHref("/iep", tabs, IEP_STUDENT_ID)).toBeUndefined();
  });

  it("tells the pages that wait for a ready plan from the plan", () => {
    expect(leavesForPlan(`${iepMonthlyRoute(IEP_STUDENT_ID)}`, IEP_STUDENT_ID)).toBe(true);
    expect(leavesForPlan(`${iepMonthlyRoute(IEP_STUDENT_ID)}/2026-11`, IEP_STUDENT_ID)).toBe(true);
    expect(leavesForPlan(`${base}/reports/abc`, IEP_STUDENT_ID)).toBe(true);
    expect(leavesForPlan(`${iepWeeklyRoute(IEP_STUDENT_ID)}`, IEP_STUDENT_ID)).toBe(true);
    expect(leavesForPlan(`${iepWeeklyRoute(IEP_STUDENT_ID)}`, IEP_STUDENT_ID)).toBe(true);
    expect(leavesForPlan(base, IEP_STUDENT_ID)).toBe(false);
    expect(leavesForPlan(`${iepPlanRoute(IEP_STUDENT_ID)}`, IEP_STUDENT_ID)).toBe(false);
    expect(leavesForPlan(`${iepProgramRoute(IEP_STUDENT_ID)}`, IEP_STUDENT_ID)).toBe(false);
    expect(leavesForPlan(`${base}x`, IEP_STUDENT_ID)).toBe(false);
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
  const COUNTS = { all: 9, ready_to_mark: 2, reports_to_review: 1, attention: true };

  it("gives the coordinator two lists with their counts, and the director none (the reports are in the Narrative tab)", () => {
    expect(iepQueueTabs([Permission.IEP_READ, Permission.IEP_MANAGE], COUNTS)).toEqual([
      { value: IepQueue.ALL, label: IepListText.ALL_STUDENTS, count: 9, dot: false },
      { value: IepQueue.READY_TO_MARK, label: IepListText.READY_TO_MARK, count: 2, dot: true },
    ]);
    expect(iepQueueTabs([Permission.IEP_READ, Permission.IEP_APPROVE], COUNTS)).toEqual([]);
  });

  it("gives the SE Teacher and a reader no lists, and counts nothing before the counts are known", () => {
    expect(iepQueueTabs([Permission.IEP_READ, Permission.IEP_WRITE], COUNTS)).toEqual([]);
    expect(iepQueueTabs([Permission.IEP_READ], COUNTS)).toEqual([]);
    expect(iepQueueTabs([Permission.IEP_MANAGE], null).map((tab) => tab.count)).toEqual([0, 0]);
  });

  it("says Ready to Mark in the status of a draft that can be marked, and the state of the plan for every other", () => {
    expect(iepListStatus(iepStudent({ ready_to_mark: true }))).toEqual({ label: IepListText.READY_TO_MARK, tone: BadgeTone.PRIMARY });
    expect(iepListStatus(iepStudent({ plan_status: IepPlanStatus.DRAFT }))).toMatchObject({ label: "Draft", tone: BadgeTone.INFO });
    expect(iepListStatus(iepStudent({ plan_status: IepPlanStatus.READY }))).toMatchObject({ label: "Ready", tone: BadgeTone.SUCCESS });
  });

  it("puts a dot on a list only while something waits in it", () => {
    const none = { all: 9, ready_to_mark: 0, reports_to_review: 0, attention: false };
    expect(iepQueueTabs([Permission.IEP_READ, Permission.IEP_MANAGE], none).map((tab) => tab.dot)).toEqual([false, false]);
    expect(iepQueueTabs([Permission.IEP_READ, Permission.IEP_MANAGE], { ...none, ready_to_mark: 1 }).map((tab) => tab.dot)).toEqual([false, true]);
    expect(iepQueueTabs([Permission.IEP_MANAGE], null).map((tab) => tab.dot)).toEqual([false, false]);
  });

  it("names the plan that waits by its month, with how many more wait after it", () => {
    const plan = iepPlanInfo({ month: "2026-06", week_number: 2 });
    expect(planMonthName(plan)).toBe("June 2026");
    expect(waitingPlanLabel({ plan, ready_plan_count: 1 })).toBe("June 2026");
    expect(waitingPlanLabel({ plan, ready_plan_count: 3 })).toBe("June 2026 +2");
    expect(waitingPlanLabel({ plan: null, ready_plan_count: 0 })).toBe(ClassText.EMPTY_VALUE);
  });

  it("adds the week column to the list of plans to mark only", () => {
    expect(iepColumns(true, IepQueue.READY_TO_MARK).map((column) => column.key).slice(0, 2)).toEqual(["student", "waiting-plan"]);
    expect(iepColumns(true, IepQueue.ALL).some((column) => column.key === "waiting-plan")).toBe(false);
    expect(iepCell(iepStudent({ plan: iepPlanInfo({ month: "2026-06", week_number: 2 }), ready_plan_count: 2 }), "waiting-plan")).toBe("June 2026 +1");
  });

  it("gives the coordinator the action column and nobody else", () => {
    expect(iepColumns(true).some((column) => column.key === "actions")).toBe(false);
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

describe("the plans of a student", () => {
  it("names a plan by its days", () => {
    const plan = { id: "4e7a0000-0000-4000-8000-000000000001", period_start: "2026-11-02", period_end: "2026-11-08", weeks: 1, copied_from_id: null, month: "2026-11", week_number: 1, days: 7, closing: [] };
    expect(planPeriodLabel(plan)).toBe("2 Nov to 8 Nov");
  });

  it("says a week of the strip shortly, from the number the server gave it", () => {
    expect(planChipLabel({ period_start: "2026-11-09", period_end: "2026-11-15", week_number: 2 })).toBe("W2, 9-15 Nov");
    expect(planChipLabel({ period_start: "2026-11-23", period_end: "2026-11-30", week_number: 4 })).toBe("W4, 23-30 Nov");
    expect(planChipLabel({ period_start: "2026-12-01", period_end: "2026-12-13", week_number: 1 })).toBe("W1, 1-13 Dec");
  });

  describe("the months and weeks of the picker", () => {
    const calendar = [
      { month: "2026-10", week_number: 1, start_date: "2026-10-01", end_date: "2026-10-11" },
      { month: "2026-10", week_number: 2, start_date: "2026-10-12", end_date: "2026-10-18" },
      { month: "2026-11", week_number: 1, start_date: "2026-11-01", end_date: "2026-11-08" },
      { month: "2026-11", week_number: 2, start_date: "2026-11-09", end_date: "2026-11-15" },
    ];
    const plan = (period_start: string, month: string, week_number: number) => ({
      ...iepPlanInfo({ period_start, period_end: period_start, month, week_number }),
      plan_status: IepPlanStatus.DRAFT,
      goal_count: 0,
      evidence_state: IepEvidenceState.NOT_STARTED,
      report: null,
      units: [{ week_starting: period_start, week_number, evidence_state: IepEvidenceState.NOT_STARTED, report: null }],
    });
    const plans = [plan("2026-11-09", "2026-11", 2), plan("2026-10-12", "2026-10", 2)];

    it("lists every month of the school year, also the ones the student has no plan in", () => {
      expect(planMonths(calendar, plans)).toEqual([
        { value: "2026-10", label: "October 2026" },
        { value: "2026-11", label: "November 2026" },
      ]);
      expect(planMonths([], plans).map((month) => month.value)).toEqual(["2026-10", "2026-11"]);
      expect(planMonths([], [])).toEqual([]);
    });

    it("lists the weeks of a month with the plan that starts on each, none where the student has no plan", () => {
      const weeks = weeksOfMonth(calendar, plans, "2026-11");
      expect(weeks.map((week) => [week.start, week.end, week.weekNumber, week.plan?.period_start ?? null])).toEqual([
        ["2026-11-01", "2026-11-08", 1, null],
        ["2026-11-09", "2026-11-15", 2, "2026-11-09"],
      ]);
      expect(weeksOfMonth(calendar, plans, "2027-01")).toEqual([]);
    });

    it("holds the weeks of a month in one plan: the plan of a day, the week of a day, and where a week ends", () => {
      const unit = (week_starting: string, week_number: number, evidence_state = IepEvidenceState.NOT_STARTED) => ({ week_starting, week_number, evidence_state, report: null });
      const month = {
        ...iepPlanInfo({ period_start: "2026-11-01", period_end: "2026-11-30", month: "2026-11", weeks: 4 }),
        plan_status: IepPlanStatus.READY,
        goal_count: 1,
        evidence_state: IepEvidenceState.SUBMITTED,
        report: null,
        units: [unit("2026-11-01", 1, IepEvidenceState.SUBMITTED), unit("2026-11-09", 2, IepEvidenceState.DRAFT), unit("2026-11-16", 3), unit("2026-11-23", 4)],
      };
      expect(planHolding([month], "2026-11-20")).toBe(month);
      expect(planHolding([month], "2026-12-01")).toBeNull();
      expect(planWeekOf(month, "2026-11-12")).toBe("2026-11-09");
      expect(planWeekOf(month, "2026-10-20")).toBe("2026-11-01");
      expect(planWeekEnd(month, "2026-11-09")).toBe("2026-11-15");
      expect(planWeekEnd(month, "2026-11-23")).toBe("2026-11-30");
      const weeks = weeksOfMonth([...calendar, { month: "2026-11", week_number: 3, start_date: "2026-11-16", end_date: "2026-11-22" }], [month], "2026-11");
      expect(weeks.map((week) => [week.start, week.plan?.id, week.plan?.evidence_state])).toEqual([
        ["2026-11-01", month.id, IepEvidenceState.SUBMITTED],
        ["2026-11-09", month.id, IepEvidenceState.DRAFT],
        ["2026-11-16", month.id, IepEvidenceState.NOT_STARTED],
      ]);
    });

    it("falls back to the plans while the calendar is not known", () => {
      expect(weeksOfMonth([], plans, "2026-10").map((week) => [week.start, week.weekNumber])).toEqual([["2026-10-12", 2]]);
    });

    it("labels a chip by its week and says in its title where its plan stands", () => {
      const [first, second] = weeksOfMonth(calendar, plans, "2026-11") as [ReturnType<typeof weeksOfMonth>[number], ReturnType<typeof weeksOfMonth>[number]];
      expect(pickerChipLabel(first)).toBe("W1, 1-8 Nov");
      expect(pickerChipTitle(first)).toContain(IepPlanText.NO_PLAN);
      expect(pickerChipTitle(second)).toContain("Draft");
    });
  });

  describe("the week in the address", () => {
    it("keeps the week looked at, and nothing for this week", () => {
      expect(withWeek("/iep/students/1/plan", "2026-11-09")).toBe("/iep/students/1/plan?week=2026-11-09");
      expect(withWeek("/iep/students/1/plan", null)).toBe("/iep/students/1/plan");
    });

    it("reads the week from the address only when it is a date", () => {
      expect(weekOfSearch(new URLSearchParams("week=2026-11-09"))).toBe("2026-11-09");
      expect(weekOfSearch(new URLSearchParams("week=soon"))).toBeNull();
      expect(weekOfSearch(new URLSearchParams(""))).toBeNull();
    });
  });
});

describe("the list of students says what matters", () => {
  const quiet = iepStudent({ awaiting_review: 0, overdue_weeks: 0, outstanding_actions: [] });

  it("leaves out a column in which no student has a value, and keeps one in which some has", () => {
    const labels = (rows: Parameters<typeof iepColumns>[2]) => iepColumns(true, undefined, rows).map((column) => column.label);

    expect(labels([quiet])).not.toContain("Awaiting Review");
    expect(labels([quiet])).not.toContain("Overdue");
    expect(labels([quiet])).not.toContain("Open Items");
    expect(labels([quiet, iepStudent({ awaiting_review: 2 })])).toContain("Awaiting Review");
    expect(labels([quiet, iepStudent({ overdue_weeks: 1 })])).toContain("Overdue");
    expect(iepColumns(true).map((column) => column.label)).toContain("Overdue");
  });
});

describe("the way through the IEP", () => {
  const journey = (over: Parameters<typeof iepDesign>[0] = {}) => iepJourney(iepDesign(over));
  const states = (over: Parameters<typeof iepDesign>[0] = {}) => journey(over).map((step) => step.state);

  it("says there is no plan for the month, and nothing is open yet", () => {
    const steps = journey({ plan: null, plan_status: IepPlanStatus.NOT_STARTED, goals: [] });
    expect(steps[0]).toMatchObject({ title: "Plan for This Month", detail: "There is no plan for this month yet.", state: JourneyState.NOW });
    expect(steps.slice(1).map((step) => step.state)).toEqual([JourneyState.LOCKED, JourneyState.LOCKED, JourneyState.LOCKED]);
  });

  it("names the plan by its month, says a draft has no goal yet, and asks for the first goal", () => {
    const steps = journey({ plan_status: IepPlanStatus.DRAFT, goals: [] });
    expect(steps[0]).toMatchObject({ title: "Plan for November 2026", detail: "A draft with no goal yet." });
    expect(steps[1]!.detail).toBe(IepStepText.ADD_GOAL);
    expect(states({ plan_status: IepPlanStatus.DRAFT, goals: [] })).toEqual([JourneyState.NOW, JourneyState.LOCKED, JourneyState.LOCKED, JourneyState.LOCKED]);
  });

  it("is the coordinator's turn once the draft holds what it needs, and the weeks open once the plan is ready", () => {
    expect(states({ plan_status: IepPlanStatus.DRAFT })).toEqual([JourneyState.NOW, JourneyState.NOW, JourneyState.LOCKED, JourneyState.LOCKED]);
    expect(states({ plan_status: IepPlanStatus.READY })).toEqual([JourneyState.DONE, JourneyState.DONE, JourneyState.NOW, JourneyState.LOCKED]);
  });

  it("has no next step to give for a plan that is ready or closed", () => {
    expect(iepNextStep(iepDesign({ plan_status: IepPlanStatus.CLOSED }))).toBeNull();
    expect(iepNextStep(iepDesign({ plan_status: IepPlanStatus.READY }))).toBeNull();
    expect(iepNextStep(iepDesign({ plan_status: IepPlanStatus.DRAFT, goals: [] }))?.message).toBe(IepStepText.ADD_GOAL);
  });
});

describe("what keeps a plan from being marked ready", () => {
  const owned = iepGoal();
  it("is no goal, no active goal, no one responsible, or a note left open, in that order, and nothing when none holds", () => {
    expect(readyBlock(iepDesign({ goals: [] }))).toBe(IepStepText.ADD_GOAL);
    expect(readyBlock(iepDesign({ goals: [iepGoal({ status: IepGoalStatus.ACHIEVED })] }))).toBe(IepStepText.ALL_ACHIEVED);
    expect(readyBlock(iepDesign({ goals: [iepGoal({ current: iepVersion({ owners: [] }) })] }))).toBe(IepStepText.ASSIGN_OWNER);
    expect(readyBlock(iepDesign({ goals: [owned], open_note_count: 1, can_write: true }))).toBe(IepStepText.RESOLVE_NOTES);
    expect(readyBlock(iepDesign({ goals: [owned], open_note_count: 1, can_write: false }))).toBe(IepStepText.WAIT_FOR_NOTES);
    expect(readyBlock(iepDesign({ goals: [owned] }))).toBeNull();
  });

  it("shows the filter of the goals only for a plan with both active and achieved goals", () => {
    const achieved = iepGoal({ status: IepGoalStatus.ACHIEVED });
    expect(hasBothGoalStatuses([owned])).toBe(false);
    expect(hasBothGoalStatuses([achieved])).toBe(false);
    expect(hasBothGoalStatuses([owned, achieved])).toBe(true);
  });
});

describe("what the Overview says comes next", () => {
  const base = `/iep/students/${IEP_STUDENT_ID}`;
  const owned = iepGoal();
  const ready = (over = {}) => iepDesign({ plan_status: IepPlanStatus.READY, goals: [owned], can_write: true, ...over });
  const item = (evidence_state: IepEvidenceState, report: { id: string; status: string } | null = null) => ({ evidence_state, report });
  const ID = "c4d10000-0000-4000-8000-000000000001";

  it("is the plan to finish while it is a draft, with the way to it for the SE teacher only", () => {
    expect(overviewNext(iepDesign({ plan_status: IepPlanStatus.DRAFT, goals: [], can_write: true }), null, false)).toMatchObject({ message: IepStepText.ADD_GOAL, href: `${iepPlanRoute(IEP_STUDENT_ID)}` });
    expect(overviewNext(iepDesign({ plan_status: IepPlanStatus.DRAFT, goals: [], can_write: false }), null, false)).toMatchObject({ message: IepStepText.ADD_GOAL, href: null });
  });

  it("is the week to write, to finish and to send, for the SE teacher, and what waits for the others", () => {
    expect(overviewNext(ready(), item(IepEvidenceState.NOT_STARTED), false)?.message).toBe(IepOverviewStep.WRITE_WEEK);
    expect(overviewNext(ready(), item(IepEvidenceState.DRAFT), false)?.message).toBe(IepOverviewStep.CONTINUE_WEEK);
    expect(overviewNext(ready(), item(IepEvidenceState.SUBMITTED), false)?.message).toBe(IepOverviewStep.SEND_REPORT);
    expect(overviewNext(ready({ can_write: false }), item(IepEvidenceState.NOT_STARTED), false)).toMatchObject({ message: IepOverviewStep.WAIT_WEEK, href: null });
    expect(overviewNext(ready({ can_write: false }), item(IepEvidenceState.SUBMITTED), false)?.message).toBe(IepOverviewStep.WAIT_SEND);
  });

  it("follows the report: to send, to revise, to review for the reviewer, waiting for the rest, and approved", () => {
    expect(overviewNext(ready(), item(IepEvidenceState.SUBMITTED, { id: ID, status: "GENERATED" }), false)?.message).toBe(IepOverviewStep.SEND_REPORT);
    expect(overviewNext(ready(), item(IepEvidenceState.SUBMITTED, { id: ID, status: "REVISION_REQUESTED" }), false)).toMatchObject({ message: IepOverviewStep.REVISE_REPORT, href: `${iepWeeklyRoute(IEP_STUDENT_ID)}` });
    expect(overviewNext(ready(), item(IepEvidenceState.SUBMITTED, { id: ID, status: "EDITOR_REVIEW" }), true)).toMatchObject({ message: IepOverviewStep.REVIEW_REPORT, href: `${iepWeeklyRoute(IEP_STUDENT_ID)}` });
    expect(overviewNext(ready(), item(IepEvidenceState.SUBMITTED, { id: ID, status: "EDITOR_REVIEW" }), false)).toMatchObject({ message: IepOverviewStep.WAIT_REVIEW, href: null });
    expect(overviewNext(ready(), item(IepEvidenceState.SUBMITTED, { id: ID, status: "APPROVED" }), false)?.message).toBe(IepOverviewStep.REPORT_APPROVED);
  });

  it("has nothing to say for a student with no plan, and shows the weeks beside the overview, the plan and the weeks only", () => {
    expect(overviewNext(iepDesign({ plan_status: IepPlanStatus.NOT_STARTED, plan: null, goals: [], can_write: false }), null, false)).toMatchObject({ message: IepStepText.ADD_GOAL });
    for (const path of [base, `${iepPlanRoute(IEP_STUDENT_ID)}`, `${iepWeeklyRoute(IEP_STUDENT_ID)}`, `${iepWeeklyRoute(IEP_STUDENT_ID)}`, `${base}/reports/abc`]) expect(onWeekPage(path, IEP_STUDENT_ID)).toBe(true);
    for (const path of [`${iepPlanRoute(IEP_STUDENT_ID)}/goal`, `${iepProgramRoute(IEP_STUDENT_ID)}`, `${iepMonthlyRoute(IEP_STUDENT_ID)}`, `${iepMonthlyRoute(IEP_STUDENT_ID)}/2026-11`]) expect(onWeekPage(path, IEP_STUDENT_ID)).toBe(false);
  });
});

describe("where a week of the card of weeks leads from a report", () => {
  const unit = (week_starting: string, report: { id: string; status: string } | null) => ({ week_starting, week_number: 1, evidence_state: IepEvidenceState.SUBMITTED, report });
  const plan = {
    ...iepPlanInfo({ period_start: "2026-11-01", period_end: "2026-11-30", month: "2026-11", weeks: 2 }),
    plan_status: IepPlanStatus.READY,
    goal_count: 1,
    evidence_state: IepEvidenceState.SUBMITTED,
    report: null,
    units: [unit("2026-11-01", { id: "c4d10000-0000-4000-8000-0000000000a1", status: "APPROVED" }), unit("2026-11-09", null)],
  };
  const base = `/iep/students/${IEP_STUDENT_ID}`;

  it("opens the page of the week, or the sheet of its report for print, and the page of the week when it has no report", () => {
    expect(weekReportTarget([plan], IEP_STUDENT_ID, "2026-11-01")).toBe(`${iepWeeklyRoute(IEP_STUDENT_ID)}?week=2026-11-01`);
    expect(weekReportTarget([plan], IEP_STUDENT_ID, "2026-11-01", true)).toBe(`${base}/reports/c4d10000-0000-4000-8000-0000000000a1/view`);
    expect(weekReportTarget([plan], IEP_STUDENT_ID, "2026-11-09")).toBe(`${iepWeeklyRoute(IEP_STUDENT_ID)}?week=2026-11-09`);
  });

  it("tells where a report is told: the page of its week, of its month, or under the IEP of the semester", () => {
    const at = (report_type: IepReportType, period_start: string) => reportHomeRoute(IEP_STUDENT_ID, { id: "abc", report_type, period_start });
    expect(at(IepReportType.WEEKLY, "2026-11-09")).toBe(`${iepWeeklyRoute(IEP_STUDENT_ID)}?week=2026-11-09`);
    expect(at(IepReportType.MONTHLY, "2026-11-01")).toBe(`${iepMonthlyRoute(IEP_STUDENT_ID)}?week=2026-11-01`);
    expect(at(IepReportType.SEMESTER, "2026-07-13")).toBe(`${iepProgramRoute(IEP_STUDENT_ID)}#report-abc`);
    expect(at(IepReportType.MID_SEMESTER, "2026-07-13")).toBe(`${iepMidSemesterRoute(IEP_STUDENT_ID)}`);
  });

  it("tells a report page and a sheet for print from the rest of the student", () => {
    expect(onReportPage(`${base}/reports/abc`, IEP_STUDENT_ID)).toBe(true);
    expect(onPrintPage(`${base}/reports/abc/view`, IEP_STUDENT_ID)).toBe(true);
    expect(onPrintPage(`${base}/reports/abc`, IEP_STUDENT_ID)).toBe(false);
    expect(onReportPage(`${iepWeeklyRoute(IEP_STUDENT_ID)}`, IEP_STUDENT_ID)).toBe(false);
  });
});

describe("the week a student opens on when the address names none", () => {
  const unit = (week_starting: string, status: string | null) => ({ week_starting, week_number: 1, evidence_state: IepEvidenceState.SUBMITTED, report: status ? { id: "c4d10000-0000-4000-8000-0000000000a1", status } : null });
  const plan = (period_start: string, status: string | null) => ({ ...iepPlanInfo({ period_start, period_end: period_start, month: period_start.slice(0, 7), weeks: 1 }), plan_status: IepPlanStatus.READY, goal_count: 1, evidence_state: IepEvidenceState.SUBMITTED, report: null, units: [unit(period_start, status)] });

  it("is the latest week with a report waiting for a reviewer, and today's week for anyone else", () => {
    const plans = [plan("2026-11-02", null), plan("2026-09-07", "EDITOR_REVIEW"), plan("2026-07-01", "EDITOR_REVIEW")];

    expect(defaultPlanWeek(plans, true)).toBe("2026-09-07");
    expect(defaultPlanWeek(plans, false)).toBeNull();
  });

  it("is today's week when nothing waits, for a reviewer too", () => {
    expect(defaultPlanWeek([plan("2026-11-02", "APPROVED"), plan("2026-07-01", null)], true)).toBeNull();
    expect(defaultPlanWeek([], true)).toBeNull();
  });
});

describe("the plan of a student", () => {
  it("is told on its own pages and not on the others, whichever address it is read from", () => {
    const id = "e4d40000-0000-4000-8000-0000000000aa";
    expect(onPlanPage(iepPlanRoute(id), id)).toBe(true);
    expect(onPlanPage(`${iepPlanRoute(id)}/goal`, id)).toBe(true);
    expect(onPlanPage(`/iep/students/${id}/plan`, id)).toBe(true);
    expect(onPlanPage(`/iep/students/${id}/weekly`, id)).toBe(false);
    expect(onPlanPage(`/iep/students/${id}`, id)).toBe(false);
  });
});
