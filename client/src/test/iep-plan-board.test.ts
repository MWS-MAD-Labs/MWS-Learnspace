import { render, screen, waitFor, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { iepPlanBoardGoalsPath, iepPlanBoardGroupPath, iepPlanBoardPath, iepWeekDecisionPath, iepWeekPlansAllPath } from "#lib/constants/api.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { emptyGoalForm } from "#lib/utils/iep.ts";
import { previousWeekHold, savedStackedRows, groupsForReader, noNewGoals, weekStateOf, weekSegments } from "#lib/utils/iep-plan-board.ts";
import { schoolYearMonths } from "#lib/utils/school-date.ts";
import { hasEntries, isFilled, canRemoveGroup, boardFromSaved, changedGroups, saveBlockers, groupStatus, withoutGoals, carriedGoals, groupRevisionOf, itemsForRow, savedStudentsList, groupFormOf, groupRequestOf, savedGroupTitle, savedColumns, savedFieldRows, canSendBack, emptyRevision, revisionItems, revisionListGroups, applyBlockers, availableFor, boardProblems, canApply, canDecideRow, canSubmitRow, hasEditableRow, weekOptions, monthOptions, newGroup, reachedRows, requestOf, restRows, resultLines, withStudents } from "#lib/utils/iep-plan-board.ts";
import type { IepPlanBoardGroupInfo, IepPlanBoardRow } from "#lib/validation/iep.ts";
import { mockApi, ok } from "./academic-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
const { default: Board } = await import("#lib/components/iep/IepPlanBoard.svelte");
const { default: Goals } = await import("#lib/components/iep/IepPlanGoals.svelte");
const { confirm } = await import("#lib/stores/confirm.svelte.ts");
const { session } = await import("#lib/stores/session.svelte.ts");
import { validMe } from "./auth-fixtures.ts";

const A = "7a000000-0000-4000-8000-0000000000a1";
const B = "7a000000-0000-4000-8000-0000000000a2";
const C = "7a000000-0000-4000-8000-0000000000a3";
const row = (id: string, name: string, over: Partial<IepPlanBoardRow> = {}): IepPlanBoardRow => ({
  student: { id, full_name: name },
  plan_id: id.replace("a", "b"),
  plan_status: "DRAFT" as never,
  active_goal_count: 0,
  fillable: true,
  previous_goal_count: 0,
  week_status: "DRAFT" as never,
  week_version: 0,
  needs_previous_week: null,
  week_goals: [],
  revision_notes: [],
  ...over,
});
const ROWS = [row(A, "Alya Putri"), row(B, "Budi Santoso"), row(C, "Citra Dewi", { fillable: false, plan_status: "READY" as never })];
const filled = (key: string, isRest: boolean) => {
  const group = newGroup(key, isRest, `${key}-g`);
  group.goals[0]!.form = { ...emptyGoalForm(), goal_points: ["Greets a classmate"], strategy_points: ["Picture cards"] };
  return group;
};

describe("the groups of the plan of a month", () => {
  it("keeps a student in one group, and offers a group only the students no other group names", () => {
    const groups = withStudents([filled("rest", true), filled("one", false), filled("two", false)], "one", [A, B]);
    const moved = withStudents(groups, "two", [B]);

    expect(moved.find((group) => group.key === "one")!.student_ids).toEqual([A]);
    expect(availableFor(moved, "one", ROWS).map((item) => item.student.id)).toEqual([A, C]);
    expect(restRows(moved, ROWS).map((item) => item.student.id)).toEqual([C]);
  });

  it("reaches the students whose plan can be filled, and only those named when there is no group of the rest", () => {
    const named = withStudents([filled("one", false)], "one", [A, C]);

    expect(reachedRows(named, ROWS).map((item) => item.student.id)).toEqual([A]);
    expect(reachedRows([filled("rest", true)], ROWS).map((item) => item.student.id)).toEqual([A, B]);
  });

  it("names what is missing: a group with no students, and nobody to reach", () => {
    expect(boardProblems([filled("one", false)], ROWS)).toEqual(["A group needs students.", "No student is left for the goals to reach."]);
    expect(boardProblems([filled("rest", true)], ROWS)).toEqual([]);
  });

  it("can apply only when every goal has both texts, nobody is working, and someone is reached", () => {
    const rest = filled("rest", true);

    expect(canApply([rest], ROWS, false)).toBe(true);
    expect(canApply([rest], ROWS, true)).toBe(false);
    expect(canApply([newGroup("rest", true, "g")], ROWS, false)).toBe(false);
  });

  it("sends the texts cleaned and no students for the group of everyone not named", () => {
    const rest = filled("rest", true);
    rest.goals[0]!.form.goal_points = [" Greets a classmate ", ""];
    const body = requestOf("2026-12", "2026-12-07", [rest, withStudents([filled("one", false)], "one", [A])[0]!]);

    expect(body.week).toBe("2026-12-07");
    expect(body.groups[0]).toEqual({ student_ids: [], is_rest: true, goals: [{ goal_points: ["Greets a classmate"], strategy_points: ["Picture cards"] }] });
    expect(body.groups[1]!.student_ids).toEqual([A]);
  });

  it("tells what was filled and why a student was passed over", () => {
    const lines = resultLines({ applied: [{ student_id: A, plan_id: A, goal_count: 1 }], skipped: [{ student_id: C, reason: "PLAN_NOT_FILLABLE" as never }] }, ROWS);

    expect(lines.applied).toBe("Goals were added to 1 plans.");
    expect(lines.skipped).toEqual(["Citra Dewi: The plan is ready or closed"]);
  });

  it("offers ten months around today", () => {
    const options = monthOptions("2026-12-04");

    expect(options).toHaveLength(10);
    expect(options[0]!.value).toBe("2026-09");
    expect(options[3]!.value).toBe("2026-12");
  });
});

describe("why Save Goals is off", () => {
  it("names a goal without its words first, then who is missing, and nothing when it can be applied", () => {
    expect(applyBlockers([newGroup("rest", true, "g")], ROWS)).toEqual(["Write the goal and the strategy of every goal to apply them."]);
    expect(applyBlockers([filled("one", false)], ROWS)).toEqual(["A group needs students.", "No student is left for the goals to reach."]);
    expect(applyBlockers([filled("rest", true)], ROWS)).toEqual([]);
  });
});

describe("what to revise in a plan sent back", () => {
  const goals = [{ id: "g1" }, { id: "g2" }];

  it("needs a goal chosen and a note for each chosen goal", () => {
    const form = emptyRevision(goals);
    expect(canSendBack(form, false)).toBe(false);
    form.g1!.field = "BOTH" as never;
    expect(canSendBack(form, false)).toBe(false);
    form.g1!.text = " Make it concrete ";
    expect(canSendBack(form, false)).toBe(true);
    expect(canSendBack(form, true)).toBe(false);
    expect(revisionItems(form)).toEqual([{ goal_id: "g1", field: "BOTH", text: "Make it concrete" }]);
  });

  it("lists the open notes with the part to revise", () => {
    const groups = revisionListGroups([{ id: "n1", goal_text: "Greets", field: "STRATEGY" as never, text: "Be concrete" }]);
    expect(groups[0]!.items).toEqual([{ label: "Greets (Strategy and Support)", hint: "Be concrete" }]);
  });
});

describe("the progress of the weeks and the goals carried", () => {
  const progress = (over: Record<string, number> = {}) => ({ week: "2026-07-06", total: 3, written: 0, in_review: 0, approved: 0, ...over });

  it("says a week is empty, a draft, in review or approved by how far it is written", () => {
    expect([weekStateOf(undefined), weekStateOf(progress()), weekStateOf(progress({ written: 2 })), weekStateOf(progress({ written: 3, in_review: 1 })), weekStateOf(progress({ written: 3, approved: 3 }))]).toEqual(["EMPTY", "EMPTY", "DRAFT", "IN_REVIEW", "APPROVED"]);
    expect(weekSegments(["2026-07-06", "2026-07-13"], [progress({ written: 1 })]).map((segment) => [segment.label, segment.status])).toEqual([["Week 1", "Draft"], ["Week 2", "Nothing written"]]);
  });

  it("warns only when nothing new is written while goals are carried in", () => {
    expect([noNewGoals([], [{ active_goal_count: 1 }]), noNewGoals([], [{ active_goal_count: 0 }]), noNewGoals([{}], [{ active_goal_count: 1 }])]).toEqual([true, false, false]);
  });
});

describe("the written groups one under the other", () => {
  it("gives each group a title row, its students and goals, numbers a goal only in a group with more, and sets a group apart from the one before", () => {
    const one = info({ id: "7a000000-0000-4000-8000-0000000000a1", is_rest: false, goals: [{ goal_text: "First goal", strategy_support: "Cards" }, { goal_text: "Second goal", strategy_support: "Songs" }] as never });
    const two = info({ id: "7a000000-0000-4000-8000-0000000000a2", is_rest: false, goals: [{ goal_text: "Another", strategy_support: "Games" }] as never });
    const rows = savedStackedRows([one, two]);

    expect(rows.map((row) => row.label)).toEqual(["Group 1", "Students", "Goal 1", "Strategy and Support", "Goal 2", "Strategy and Support", "Group 2", "Students", "Goal", "Strategy and Support"]);
    expect(rows.filter((row) => row.start).map((row) => row.label)).toEqual(["Group 2"]);
  });
});

describe("the groups a reader sees", () => {
  it("shows the SE teacher every group and the coordinator only a group with a plan that was sent", () => {
    const draft = row(A, "Alya Putri");
    const sent = { ...row(B, "Budi Santoso"), week_status: "IN_REVIEW" as never };
    const groups = [info({ students: [{ id: A, full_name: "Alya Putri" }] }), info({ id: G2, is_rest: false, students: [{ id: B, full_name: "Budi Santoso" }] })];

    expect(groupsForReader(groups, [draft, sent], true)).toHaveLength(2);
    expect(groupsForReader(groups, [draft, sent], false).map((group) => group.id)).toEqual([G2]);
    expect(groupsForReader(groups, [draft], false)).toEqual([]);
  });
});

describe("the months of the school year", () => {
  it("offers the months of the school year when it is known, and the one asked for when it is outside", () => {
    const year = schoolYearMonths({ start_date: "2026-07-13", end_date: "2027-06-30" });

    expect(year).toHaveLength(12);
    expect([year[0], year.at(-1)]).toEqual(["2026-07", "2027-06"]);
    expect(monthOptions("2026-12-04", year).map((option) => option.label).slice(0, 2)).toEqual(["July 2026", "August 2026"]);
    expect(monthOptions("2026-12-04", year, "2026-05").map((option) => option.value)[0]).toBe("2026-05");
    expect(schoolYearMonths(null)).toEqual([]);
    expect(schoolYearMonths({ start_date: "2026-07-13", end_date: null })).toHaveLength(12);
  });
});

describe("the plans of a week", () => {
  const WRITE = [Permission.USE, Permission.IEP_READ, Permission.IEP_WRITE];
  const MANAGE = [Permission.USE, Permission.IEP_READ, Permission.IEP_MANAGE];

  it("lets the SE teacher send a plan with goals that is a draft or sent back, and no one else", () => {
    expect(canSubmitRow({ week_status: "DRAFT" as never, active_goal_count: 1, needs_previous_week: null }, WRITE)).toBe(true);
    expect(canSubmitRow({ week_status: "REVISION_REQUESTED" as never, active_goal_count: 2, needs_previous_week: null }, WRITE)).toBe(true);
    expect(canSubmitRow({ week_status: "DRAFT" as never, active_goal_count: 0, needs_previous_week: null }, WRITE)).toBe(false);
    expect(canSubmitRow({ week_status: "IN_REVIEW" as never, active_goal_count: 1, needs_previous_week: null }, WRITE)).toBe(false);
    expect(canSubmitRow({ week_status: "APPROVED" as never, active_goal_count: 1, needs_previous_week: null }, WRITE)).toBe(false);
    expect(canSubmitRow({ week_status: "DRAFT" as never, active_goal_count: 1, needs_previous_week: null }, MANAGE)).toBe(false);
  });

  it("holds a plan back until the scores of the week before were sent, and says which week", () => {
    const held = { week_status: "DRAFT" as never, active_goal_count: 1, needs_previous_week: "2026-07-13" };
    expect(canSubmitRow(held, WRITE)).toBe(false);
    expect(previousWeekHold([held], ["2026-07-13", "2026-07-20"], WRITE)).toEqual({ week: "2026-07-13", label: "Week 1" });
    expect(previousWeekHold([{ ...held, needs_previous_week: null }], ["2026-07-13"], WRITE)).toBeNull();
    expect(previousWeekHold([{ ...held, active_goal_count: 0 }], ["2026-07-13"], WRITE)).toBeNull();
  });

  it("lets the coordinator decide only on a plan in review", () => {
    expect(canDecideRow({ week_status: "IN_REVIEW" as never }, MANAGE)).toBe(true);
    expect(canDecideRow({ week_status: "DRAFT" as never }, MANAGE)).toBe(false);
    expect(canDecideRow({ week_status: "IN_REVIEW" as never }, WRITE)).toBe(false);
  });

  it("offers each week of the month", () => {
    expect(weekOptions(["2026-12-07", "2026-12-14"])).toEqual([{ value: "2026-12-07", label: "Week 1" }, { value: "2026-12-14", label: "Week 2" }]);
  });
});

describe("the Plan tab", () => {
  beforeEach(() => {
    session.user = validMe({ permissions: [Permission.USE, Permission.IEP_READ, Permission.IEP_WRITE] });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("tells why Save Goals is off, next to the button", async () => {
    const month = monthOptions()[3]!.value;
    mockApi({ [iepPlanBoardPath(month)]: [ok({ month, week: `${month}-07`, weeks: [`${month}-07`], week_progress: [], items: ROWS })] });
    render(Goals);

    expect(await screen.findByText("Write the goal and the strategy of every goal to apply them.")).toBeInTheDocument();
  });

  it("sends the plans of all the students with one button, asking first, and names who was passed over", async () => {
    const month = monthOptions()[3]!.value;
    const week = `${month}-07`;
    const rows = [row(A, "Alya Putri", { active_goal_count: 2 }), row(B, "Budi Santoso", { active_goal_count: 0 })];
    const groups = [info({ students: [{ id: A, full_name: "Alya Putri" }] })];
    const fetchMock = mockApi({
      [iepPlanBoardPath(month)]: [ok({ month, week, weeks: [week], week_progress: [], items: rows, groups })],
      [iepPlanBoardPath(month, week)]: [ok({ month, week, weeks: [week], week_progress: [], items: [{ ...rows[0]!, week_status: "IN_REVIEW" }, rows[1]!], groups })],
      [iepWeekPlansAllPath("submit")]: [ok({ done: [A], skipped: [{ student_id: B, message: "Write at least one goal" }] })],
    });
    render(Board);

    expect(screen.queryByRole("button", { name: "Submit For Review" })).toBeNull();
    await userEvent.click(await screen.findByRole("button", { name: "Submit All" }));
    await waitFor(() => expect(confirm.request).not.toBeNull());
    confirm.answer(true);

    expect(await screen.findByText("In Review")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Submit All" })).toBeDisabled();
    const calls = fetchMock.mock.calls as unknown as [string, RequestInit][];
    expect(JSON.parse(String(calls.find(([url]) => String(url).endsWith("/week-plans/submit"))![1].body))).toEqual({ week_starting: week });
  });

  it("has no form of goals once every plan is in review or approved, and has it while one is a draft or sent back", async () => {
    expect(hasEditableRow([{ week_status: "APPROVED" as never }, { week_status: "IN_REVIEW" as never }])).toBe(false);
    expect(hasEditableRow([{ week_status: "APPROVED" as never }, { week_status: "REVISION_REQUESTED" as never }])).toBe(true);
    const month = monthOptions()[3]!.value;
    const week = `${month}-07`;
    mockApi({ [iepPlanBoardPath(month)]: [ok({ month, week, weeks: [week], week_progress: [], items: [row(A, "Alya Putri", { week_status: "APPROVED" as never })] })] });
    render(Board);

    expect(await screen.findByRole("button", { name: "Submit All" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Save Goals" })).toBeNull();
    expect(screen.queryByRole("radio", { name: "Per Group" })).toBeNull();
  });

  it("warns before sending a week with no new goal while goals are carried in, and sends once confirmed", async () => {
    const month = monthOptions()[3]!.value;
    const week = `${month}-14`;
    const rows = [row(A, "Alya Putri", { active_goal_count: 1 })];
    mockApi({
      [iepPlanBoardPath(month)]: [ok({ month, week, weeks: [`${month}-07`, week], week_progress: [], items: rows, groups: [] })],
      [iepPlanBoardPath(month, week)]: [ok({ month, week, weeks: [`${month}-07`, week], week_progress: [], items: rows, groups: [] })],
      [iepWeekPlansAllPath("submit")]: [ok({ done: [A], skipped: [] })],
    });
    render(Board);

    await userEvent.click(await screen.findByRole("button", { name: "Submit All" }));
    await waitFor(() => expect(confirm.request?.title).toBe("No New Goal This Week"));
    confirm.answer(true);
    await waitFor(() => expect(confirm.request).toBeNull());
  });

  it("titles the goals of earlier weeks Previous Goal, with no note under them", async () => {
    const month = monthOptions()[3]!.value;
    const week = `${month}-14`;
    const carried = { id: "7a000000-0000-4000-8000-0000000000f1", goal_text: "Greets a classmate", strategy_support: "Picture cards", introduced_week: `${month}-07` };
    mockApi({ [iepPlanBoardPath(month)]: [ok({ month, week, weeks: [`${month}-07`, week], week_progress: [], items: [row(A, "Alya Putri", { week_goals: [carried] })], groups: [] })] });
    render(Board);

    expect(await screen.findByRole("heading", { name: "Previous Goal" })).toBeInTheDocument();
    expect(screen.getByText("Greets a classmate")).toBeInTheDocument();
    expect(screen.queryByText(/not achieved yet/)).toBeNull();
  });

  it("reads the goals of earlier weeks one under the other, only the goal numbered, with a heavier line between", async () => {
    const month = monthOptions()[3]!.value;
    const week = `${month}-14`;
    const goal = (id: string, text: string) => ({ id, goal_text: text, strategy_support: "Picture cards", introduced_week: `${month}-07` });
    const rows = [row(A, "Alya Putri", { week_goals: [goal("7a000000-0000-4000-8000-0000000000f1", "First goal"), goal("7a000000-0000-4000-8000-0000000000f2", "Second goal")] })];
    mockApi({ [iepPlanBoardPath(month)]: [ok({ month, week, weeks: [`${month}-07`, week], week_progress: [], items: rows, groups: [] })] });
    render(Board);

    const table = (await screen.findByRole("heading", { name: "Previous Goal" })).parentElement!.querySelector("table")!;
    const labels = [...table.querySelectorAll("tbody tr")].map((tr) => tr.querySelector("td, th")?.textContent?.trim());
    expect(labels).toEqual(["Goal 1", "Strategy and Support", "Since", "Students", "Goal 2", "Strategy and Support", "Since", "Students"]);
    expect(table.querySelectorAll("tr.start")).toHaveLength(1);
  });

  it("shows each week of the month as a segment that says how far it is, and picks the week on a click", async () => {
    const month = monthOptions()[3]!.value;
    const week = `${month}-07`;
    mockApi({
      [iepPlanBoardPath(month)]: [ok({ month, week, weeks: [week, `${month}-14`], week_progress: [{ week, total: 2, written: 2, in_review: 0, approved: 0 }, { week: `${month}-14`, total: 2, written: 0, in_review: 0, approved: 0 }], items: [row(A, "Alya Putri")], groups: [] })],
      [iepPlanBoardPath(month, `${month}-14`)]: [ok({ month, week: `${month}-14`, weeks: [week, `${month}-14`], week_progress: [], items: [row(A, "Alya Putri")], groups: [] })],
    });
    render(Board);

    expect(await screen.findByRole("button", { name: "Week 1: Draft" })).toHaveAttribute("aria-pressed", "true");
    await userEvent.click(screen.getByRole("button", { name: "Week 2: Nothing written" }));
    await waitFor(() => expect(screen.getByRole("button", { name: /Week 2/ })).toHaveAttribute("aria-pressed", "true"));
  });

  it("keeps Submit All off when no plan with a goal is a draft", async () => {
    const month = monthOptions()[3]!.value;
    mockApi({ [iepPlanBoardPath(month)]: [ok({ month, week: `${month}-07`, weeks: [`${month}-07`], week_progress: [], items: [row(A, "Alya Putri", { active_goal_count: 0 })] })] });
    render(Board);

    expect(await screen.findByRole("button", { name: "Submit All" })).toBeDisabled();
  });

  it("gives the coordinator Approve All for the plans in review", async () => {
    session.user = validMe({ permissions: [Permission.USE, Permission.IEP_READ, Permission.IEP_MANAGE] });
    const month = monthOptions()[3]!.value;
    const week = `${month}-07`;
    mockApi({
      [iepPlanBoardPath(month)]: [ok({ month, week, weeks: [week], week_progress: [], items: [row(A, "Alya Putri", { week_status: "IN_REVIEW" as never, week_version: 2 })], groups: [info({ students: [{ id: A, full_name: "Alya Putri" }] })] })],
      [iepPlanBoardPath(month, week)]: [ok({ month, week, weeks: [week], week_progress: [], items: [row(A, "Alya Putri", { week_status: "APPROVED" as never })], groups: [info({ students: [{ id: A, full_name: "Alya Putri" }] })] })],
      [iepWeekPlansAllPath("approve")]: [ok({ done: [A], skipped: [] })],
    });
    render(Board);

    expect(screen.queryByRole("button", { name: "Submit All" })).toBeNull();
    await userEvent.click(await screen.findByRole("button", { name: "Approve All" }));
    await waitFor(() => expect(confirm.request).not.toBeNull());
    confirm.answer(true);

    expect(await screen.findByText("Approved")).toBeInTheDocument();
  });

  it("keeps a draft from the coordinator: no group and no note of students without goals until the plan is sent", async () => {
    session.user = validMe({ permissions: [Permission.USE, Permission.IEP_READ, Permission.IEP_MANAGE] });
    const month = monthOptions()[3]!.value;
    const week = `${month}-07`;
    mockApi({ [iepPlanBoardPath(month)]: [ok({ month, week, weeks: [week], week_progress: [], items: [row(A, "Alya Putri"), row(B, "Budi Santoso")], groups: [info()] })] });
    render(Board);

    expect(await screen.findByText("No plan has been sent for this week yet.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Approve:/ })).toBeNull();
    expect(screen.queryByText(/Students without goals/)).toBeNull();
  });

  it("shows the coordinator the goals by group with a menu to decide, no group editor, and sends one back with what to revise", async () => {
    session.user = validMe({ permissions: [Permission.USE, Permission.IEP_READ, Permission.IEP_MANAGE] });
    const month = monthOptions()[3]!.value;
    const week = `${month}-07`;
    const goalId = "7a000000-0000-4000-8000-0000000000c1";
    const rows = [row(A, "Alya Putri", { active_goal_count: 1, week_status: "IN_REVIEW" as never, week_version: 3, week_goals: [{ id: goalId, goal_text: "Greets a classmate", strategy_support: "Picture cards", introduced_week: "2026-12-07" }] })];
    const groups = [info({ students: [{ id: A, full_name: "Alya Putri" }] })];
    const fetchMock = mockApi({
      [iepPlanBoardPath(month)]: [ok({ month, week, weeks: [week], week_progress: [], items: rows, groups })],
      [iepPlanBoardPath(month, week)]: [ok({ month, week, weeks: [week], week_progress: [], items: [{ ...rows[0]!, week_status: "REVISION_REQUESTED" }], groups })],
      [iepWeekDecisionPath(rows[0]!.plan_id, week)]: [ok({ plan_id: rows[0]!.plan_id, weeks: [] })],
    });
    render(Board);

    await userEvent.click(await screen.findByRole("button", { name: "Request Revision: Everyone" }));
    const sendBack = await screen.findByRole("button", { name: "Send Back" });
    expect(sendBack).toBeDisabled();
    expect(within(screen.getByRole("dialog")).getByText("Picture cards")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Part to Revise/ }));
    await userEvent.click(await screen.findByRole("option", { name: "Both" }));
    await userEvent.type(await screen.findByLabelText("What to change"), "Make the strategy concrete");
    await waitFor(() => expect(sendBack).toBeEnabled());
    await userEvent.click(sendBack);

    expect(await screen.findByText("Revision Requested")).toBeInTheDocument();
    expect(screen.queryByRole("radio", { name: "Per Group" })).toBeNull();
    const calls = fetchMock.mock.calls as unknown as [string, RequestInit][];
    const post = calls.find(([url]) => String(url).endsWith("/decision"));
    expect(JSON.parse(String(post![1].body))).toEqual({ decision: "REQUEST_REVISION", expected_version: 3, items: [{ goal_id: goalId, field: "BOTH", text: "Make the strategy concrete" }] });
  });

  it("lists the plans of the month and keeps Save Goals off until the goals are written", async () => {
    const month = monthOptions()[3]!.value;
    mockApi({ [iepPlanBoardPath(month)]: [ok({ month, week: `${month}-07`, weeks: [`${month}-07`], week_progress: [], items: ROWS })] });
    render(Goals);

    expect(await screen.findByRole("heading", { name: "Everyone" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Everyone" })).toBeChecked();
    expect(screen.getByRole("button", { name: "Save Goals" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Reset" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Add Group" })).toBeNull();
  });

  it("writes the goals once, asks first, applies them and says who was passed over", async () => {
    const month = monthOptions()[3]!.value;
    const fetchMock = mockApi({
      [iepPlanBoardPath(month)]: [ok({ month, week: `${month}-07`, weeks: [`${month}-07`], week_progress: [], items: ROWS }), ok({ month, week: `${month}-07`, weeks: [`${month}-07`], week_progress: [], items: ROWS })],
      [iepPlanBoardGoalsPath()]: [{ status: 201, body: { data: { applied: [{ student_id: A, plan_id: A, goal_count: 1 }, { student_id: B, plan_id: B, goal_count: 1 }], skipped: [{ student_id: C, reason: "PLAN_NOT_FILLABLE" }] } } }],
    });
    render(Goals);
    await screen.findByRole("heading", { name: "Everyone" });

    await userEvent.type(screen.getAllByRole("textbox")[0]!, "Greets a classmate");
    await userEvent.type(screen.getAllByRole("textbox")[1]!, "Picture cards");
    const apply = screen.getByRole("button", { name: "Save Goals" });
    await waitFor(() => expect(apply).toBeEnabled());
    await userEvent.click(apply);
    await waitFor(() => expect(confirm.request).not.toBeNull());
    confirm.answer(true);

    expect(await screen.findByText("Goals were added to 2 plans.")).toBeInTheDocument();
    expect(screen.getByText("Citra Dewi: The plan is ready or closed")).toBeInTheDocument();
    const calls = fetchMock.mock.calls as unknown as [string, RequestInit][];
    const post = calls.find(([url]) => String(url).endsWith("/plan-board/goals"));
    expect(JSON.parse(String(post![1].body))).toMatchObject({ month, groups: [{ is_rest: true, student_ids: [] }] });
  });
});

const G1 = "7a000000-0000-4000-8000-0000000000c1";
const G2 = "7a000000-0000-4000-8000-0000000000c2";
const info = (over: Partial<IepPlanBoardGroupInfo> = {}): IepPlanBoardGroupInfo => ({
  id: G1,
  is_rest: true,
  students: [{ id: A, full_name: "Alya Putri" }, { id: B, full_name: "Budi Santoso" }],
  goals: [{ goal_text: "Greets a classmate", strategy_support: "Picture cards" }],
  editable: true,
  ...over,
});

describe("the goals already written for the week", () => {
  it("makes the form of an edit from a group, and sends its goals and its students, the group of everyone too", () => {
    const form = groupFormOf(info({ is_rest: false }));

    expect(form.goals[0]!.form.goal_points).toEqual(["Greets a classmate"]);
    expect(groupRequestOf("2026-12", form)).toEqual({ month: "2026-12", student_ids: [A, B], goals: [{ goal_points: ["Greets a classmate"], strategy_points: ["Picture cards"] }] });
    expect(groupRequestOf("2026-12", groupFormOf(info()))).toHaveProperty("student_ids", [A, B]);
  });

  it("puts the goals written in the form, with a group of everyone to write in when there is none", () => {
    expect(boardFromSaved([info()]).map((group) => [group.id, group.is_rest])).toEqual([[G1, true]]);
    const named = boardFromSaved([info({ is_rest: false })]);
    expect(named.map((group) => group.is_rest)).toEqual([true, false]);
    expect(named[0]!.id ?? null).toBeNull();
    expect(boardFromSaved([info({ editable: false })]).map((group) => group.id ?? null)).toEqual([null]);
  });

  it("keeps Save Goals off without a change, without the words, and without students in a named group", () => {
    const form = groupFormOf(info({ is_rest: false }));
    const initial = { [G1]: JSON.stringify(groupRequestOf("2026-12", form)) };
    const changed = (group: typeof form) => changedGroups([group], initial, "2026-12");

    expect(changed(form)).toEqual([]);
    expect(saveBlockers([form], [], ROWS)).toEqual(["Write the goal and the strategy of every goal to apply them."]);
    const edited = { ...form, goals: [{ ...form.goals[0]!, form: { ...form.goals[0]!.form, goal_points: ["Greets a classmate by name"] } }] };
    expect(changed(edited)).toHaveLength(1);
    expect(saveBlockers([edited], changed(edited), ROWS)).toEqual([]);
    expect(saveBlockers([{ ...edited, student_ids: [] }], changed({ ...edited, student_ids: [] }), ROWS)).toEqual(["A group needs students."]);
    const blank = { ...edited, goals: [{ key: "x", form: { ...emptyGoalForm() } }] };
    expect(saveBlockers([blank], changed(blank), ROWS)).toEqual(["Write the goal and the strategy of every goal to apply them."]);
  });

  it("names the groups in order", () => {
    const groups = [info(), info({ id: G2, is_rest: false, students: [{ id: C, full_name: "Citra Dewi" }] })];

    expect(savedGroupTitle(groups, 0)).toBe("Everyone");
    expect(savedGroupTitle(groups, 1)).toBe("Group 1");
  });

  it("turns the groups sideways: a column for each group, and a goal and a strategy row as far as the longest group reaches", () => {
    const groups = [info({ goals: [{ goal_text: "One", strategy_support: "A" }, { goal_text: "Two", strategy_support: "B" }] }), info({ id: G2, is_rest: false })];

    expect(savedColumns(groups).map((column) => column.label)).toEqual(["Written", "Everyone", "Group 1"]);
    expect(savedFieldRows(groups).map((field) => field.label)).toEqual(["Students", "Status", "Goal", "Strategy and Support", "Goal", "Strategy and Support"]);
  });

  it("shows a table of the goals written for the week to read, with no Edit Group for the SE teacher", async () => {
    const month = monthOptions()[3]!.value;
    const week = `${month}-07`;
    const board = ok({ month, week, weeks: [week], week_progress: [], items: [row(A, "Alya Putri"), row(B, "Budi Santoso")], groups: [info(), info({ id: G2, is_rest: false, editable: false, students: [{ id: C, full_name: "Citra Dewi" }] })] });
    mockApi({ [iepPlanBoardPath(month)]: [board] });
    session.user = validMe({ permissions: [Permission.USE, Permission.IEP_READ, Permission.IEP_WRITE] });
    render(Board);
    await screen.findByRole("table", { name: "Goals written for the week" });

    expect(screen.queryByRole("button", { name: /^Edit Group/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Save Goals" })).toBeNull();
    expect(screen.getByRole("button", { name: "Add Goals" })).toBeInTheDocument();
  });
});

describe("the goals already written, changed on the page of the goals", () => {
  it("opens with the goals written, and sends them with Save Goals once one is changed", async () => {
    const month = monthOptions()[3]!.value;
    const week = `${month}-07`;
    const fetchMock = mockApi({
      [iepPlanBoardPath(month)]: [ok({ month, week, weeks: [week], week_progress: [], items: [row(A, "Alya Putri"), row(B, "Budi Santoso")], groups: [info({ goals: [{ goal_text: "Greets a classmate by name", strategy_support: "Picture cards" }] })] }), ok({ month, week, weeks: [week], week_progress: [], items: [], groups: [] })],
      [iepPlanBoardGroupPath(G1)]: [ok({ month, week, weeks: [week], week_progress: [], items: [], groups: [] })],
    });
    session.user = validMe({ permissions: [Permission.USE, Permission.IEP_READ, Permission.IEP_WRITE] });
    render(Goals);

    const save = await screen.findByRole("button", { name: "Save Goals" });
    expect(screen.getAllByRole("textbox")[0]).toHaveValue("Greets a classmate by name");
    expect(save).toBeDisabled();
    await userEvent.type(screen.getAllByRole("textbox")[0]!, "!");
    await waitFor(() => expect(save).toBeEnabled());
    await userEvent.click(save);
    await waitFor(() => expect(confirm.request).not.toBeNull());
    confirm.answer(true);

    await waitFor(() => {
      const put = (fetchMock.mock.calls as unknown as [string, RequestInit][]).find(([url, init]) => String(url).includes("/plan-board/groups/") && init?.method === "PUT");
      expect(JSON.parse(String(put![1].body))).toMatchObject({ month, goals: [{ goal_points: ["Greets a classmate by name!"] }] });
    });
  });
});

describe("the form of new goals: for everyone or per group", () => {
  const open = async () => {
    const month = monthOptions()[3]!.value;
    mockApi({ [iepPlanBoardPath(month)]: [ok({ month, week: `${month}-07`, weeks: [`${month}-07`], week_progress: [], items: ROWS })] });
    session.user = validMe({ permissions: [Permission.USE, Permission.IEP_READ, Permission.IEP_WRITE] });
    render(Goals);
    await screen.findByRole("heading", { name: "Everyone" });
  };

  it("leaves a group nobody wrote in out of the request and out of what keeps Apply off", () => {
    const empty = newGroup("group-1", false, "goal-1");

    expect(isFilled(empty)).toBe(false);
    expect(requestOf("2026-12", null, [filled("group-0", true), empty]).groups).toHaveLength(1);
    expect(canApply([filled("group-0", true), empty], ROWS, false)).toBe(true);
    expect(canApply([newGroup("group-0", true, "goal-0")], ROWS, false)).toBe(false);
    expect(hasEntries([empty])).toBe(false);
    expect(hasEntries([filled("group-0", true)])).toBe(true);
  });

  it("lets a named group go only while another stays", () => {
    const named = (key: string) => newGroup(key, false, `${key}-g`);

    expect(canRemoveGroup([newGroup("r", true, "r-g"), named("a")])).toBe(false);
    expect(canRemoveGroup([newGroup("r", true, "r-g"), named("a"), named("b")])).toBe(true);
  });

  it("shows one side at a time, keeps what is written on the other, and puts Add Group under the groups", async () => {
    await open();

    await userEvent.type(screen.getAllByRole("textbox")[0]!, "For everyone");
    await userEvent.click(screen.getByRole("radio", { name: "Per Group" }));
    expect(screen.getByRole("heading", { name: "Group 1" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Everyone" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Remove Group" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Add Group" }));
    expect(screen.getByRole("heading", { name: "Group 2" })).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Remove Group" })).toHaveLength(2);
    await userEvent.click(screen.getByRole("radio", { name: "Everyone" }));
    expect(screen.getByDisplayValue("For everyone")).toBeInTheDocument();
  });

  it("offers Reset only once something is written, and clears everything after asking", async () => {
    await open();
    expect(screen.queryByRole("button", { name: "Reset" })).toBeNull();

    await userEvent.type(screen.getAllByRole("textbox")[0]!, "Something");
    await userEvent.click(await screen.findByRole("button", { name: "Reset" }));
    await waitFor(() => expect(confirm.request).not.toBeNull());
    confirm.answer(true);

    await waitFor(() => expect(screen.queryByDisplayValue("Something")).toBeNull());
    expect(screen.queryByRole("button", { name: "Reset" })).toBeNull();
  });
});

describe("where the plans of a group stand", () => {
  const rows = [
    row(A, "Alya Putri", { week_status: "APPROVED" as never }),
    row(B, "Budi Santoso", { week_status: "REVISION_REQUESTED" as never, revision_notes: [{ id: "7a000000-0000-4000-8000-0000000000d1", goal_text: "Greets", field: "GOAL" as never, text: "Be specific" }] }),
  ];
  const both = info({ students: [{ id: A, full_name: "Alya Putri" }, { id: B, full_name: "Budi Santoso" }] });

  it("shows the status that most needs attention, and says in the list what each student's plan asks", () => {
    expect(groupStatus(both, rows)).toBe("REVISION_REQUESTED");
    expect(groupStatus(info({ students: [{ id: A, full_name: "Alya Putri" }] }), rows)).toBe("APPROVED");
    expect(savedStudentsList(both, rows)[0]!.items).toEqual([{ label: "Alya Putri", hint: "Approved" }, { label: "Budi Santoso", hint: "Revision Requested: Be specific" }]);
  });

  it("names the students with no goal this week, and tells the goals of earlier weeks once with who follows them", () => {
    const goal = (id: string, introduced_week: string) => ({ id, goal_text: "x", strategy_support: "y", introduced_week });
    const mixed = [
      row(A, "Alya Putri"),
      row(B, "Budi Santoso", { week_goals: [goal("7a000000-0000-4000-8000-0000000000d2", "2026-12-07")] }),
      row(C, "Citra Dewi", { week_goals: [goal("7a000000-0000-4000-8000-0000000000d3", "2026-12-07"), goal("7a000000-0000-4000-8000-0000000000d4", "2026-12-14")] }),
    ];

    expect(withoutGoals(mixed).map((item) => item.student.id)).toEqual([A]);
    const carried = carriedGoals(mixed, "2026-12-14");
    expect(carried).toHaveLength(1);
    expect(carried[0]).toMatchObject({ since: "2026-12-07" });
    expect(carried[0]!.students.map((student) => student.id)).toEqual([B, C]);
    expect(carriedGoals(mixed, "2026-12-07")).toEqual([]);
    expect(carriedGoals(mixed, null)).toEqual([]);
  });

  it("sends a group's notes to each student's goal with the same words, and leaves out one who has none", () => {
    const mine = row(A, "Alya Putri", { week_goals: [{ id: "7a000000-0000-4000-8000-0000000000e1", goal_text: "Greets a classmate", strategy_support: "Picture cards", introduced_week: "2026-12-07" }] });
    const other = row(B, "Budi Santoso", { week_goals: [{ id: "7a000000-0000-4000-8000-0000000000e2", goal_text: "Another goal", strategy_support: "Other", introduced_week: "2026-12-07" }] });
    const group = groupRevisionOf("Everyone", info(), [mine, other]);
    const items = [{ goal_id: "goal-0", field: "GOAL" as never, text: "Be specific" }];

    expect(itemsForRow(items, group, mine)).toEqual([{ goal_id: "7a000000-0000-4000-8000-0000000000e1", field: "GOAL", text: "Be specific" }]);
    expect(itemsForRow(items, group, other)).toEqual([]);
  });
});

