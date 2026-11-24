import { cleanup, fireEvent, render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { iepGoalPath, iepGoalVersionsPath, iepGoalsPath, iepPlanReadPath, iepProgramPath, iepStudentPath, iepStudentPlansPath, iepStudentProgramsPath } from "#lib/constants/api.ts";
import { IepFormText, IepGoalPageText, IepText } from "#lib/constants/copy.ts";
import { IepPlanStatus } from "#lib/constants/iep.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { iepPlanRoute } from "#lib/utils/iep.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import { mockApi as baseMockApi, ok } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";
import { GOAL_ID, IEP_STUDENT_ID, PLAN_ID, TEACHER, iepDesign, iepGoal, iepVersion } from "./iep-fixtures.ts";
import { PROGRAM_ID, iepProgram, programList } from "./iep-program-fixtures.ts";

const { goto, pageState } = vi.hoisted(() => ({ goto: vi.fn(), pageState: { params: {} as Record<string, string>, url: new URL("http://app.test/iep") } }));
vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto, afterNavigate: () => undefined }));
vi.mock("$app/state", () => ({ page: pageState }));

const { default: GoalPage } = await import("./harness/IepGoalFormHarness.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");

const WRITER = [Permission.USE, Permission.IEP_READ, Permission.IEP_WRITE];
const READER = [Permission.USE, Permission.IEP_READ];
const DESIGN = iepStudentPath(IEP_STUDENT_ID);
const PLANS = iepStudentPlansPath(IEP_STUDENT_ID);
const PROGRAMS = iepStudentProgramsPath(IEP_STUDENT_ID);
const PLAN_ADDRESS = iepPlanRoute(IEP_STUDENT_ID);
const SHORT = "e4d40000-0000-4000-8000-000000000001";
const SHORT_TWO = "e4d40000-0000-4000-8000-000000000002";
const OTHER_GOAL = "7b3f0000-0000-4000-8000-000000000044";

// The IEP of the semester: one long term goal with two short term goals, the first with two strategies.
const program = () => {
  const content = iepProgram().content;
  content.GOALS.goals = [
    {
      id: "e3c30000-0000-4000-8000-000000000001",
      number: "1",
      area: "Area Kognitif",
      statement: "Follows steps alone",
      short_goals: [
        { id: SHORT, number: "1.1", statement: "Follows two to three steps in a small group", strategies: [{ title: "Self-Monitoring", description: "The teacher trains a checklist." }, { title: "Visual Supports", description: "Short written steps." }] },
        { id: SHORT_TWO, number: "1.2", statement: "Keeps focus in a bigger group", strategies: [] },
      ],
    },
  ];
  return iepProgram({ content });
};

const mockApi = (design = iepDesign({ goals: [], plan_status: IepPlanStatus.NOT_STARTED, version: 0, supports: [TEACHER] }), routes: Record<string, ReturnType<typeof ok>[]> = {}) =>
  baseMockApi({
    [DESIGN]: [ok(design)],
    [iepPlanReadPath(PLAN_ID)]: [ok(design)],
    [PLANS]: Array(6).fill(ok({ items: [] })),
    [PROGRAMS]: [ok(programList())],
    [PROGRAM_PATH]: [ok(program())],
    ...routes,
  });
const PROGRAM_PATH = iepProgramPath(PROGRAM_ID);

const calls = (fetch: ReturnType<typeof vi.fn>, method: string) => fetch.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === method);
const sent = (fetch: ReturnType<typeof vi.fn>, method: string) => JSON.parse(String((calls(fetch, method)[0]![1] as RequestInit).body));

const open = async (design?: ReturnType<typeof iepDesign>, query = "", permissions: string[] = WRITER, routes: Record<string, ReturnType<typeof ok>[]> = {}) => {
  pageState.params = { id: IEP_STUDENT_ID };
  pageState.url = new URL(`http://app.test${PLAN_ADDRESS}/goal${query}`);
  const fetch = mockApi(design, routes);
  session.user = validMe({ permissions });
  render(GoalPage);
  return fetch;
};
const goalBox = (n = 1) => screen.findByLabelText(`${IepFormText.GOAL_LABEL} ${IepGoalPageText.POINT} ${n}`);
const strategyBox = (n = 1) => screen.findByLabelText(`${IepFormText.STRATEGY_LABEL} ${IepGoalPageText.POINT} ${n}`);
const write = (box: HTMLElement, value: string) => fireEvent.input(box, { target: { value } });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-05T03:00:00Z"));
});

afterEach(() => {
  session.user = null;
  toast.clear();
  goto.mockClear();
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("the page where a goal is written", () => {
  it("opens empty with the SE Teacher named, Save off until the goal and the strategy are written, and sends them", async () => {
    const fetch = await open();
    await goalBox();
    expect(screen.getByRole("heading", { name: IepGoalPageText.ADD })).toBeInTheDocument();
    expect(screen.getByText(TEACHER.name)).toBeInTheDocument();
    const save = screen.getByRole("button", { name: IepGoalPageText.SAVE });
    expect(save).toBeDisabled();
    baseMockApi({ [DESIGN]: [ok(iepDesign())], [iepGoalsPath(PLAN_ID)]: [{ status: 201, body: { data: iepDesign({ version: 2 }) } }], [PLANS]: [ok({ items: [] })] });

    await write(await goalBox(), "  Greets a classmate by name  ");
    await write(await strategyBox(), "Picture cards");
    expect(save).toBeEnabled();
    await userEvent.click(save);

    await vi.waitFor(() => expect(goto).toHaveBeenCalledWith(PLAN_ADDRESS));
    void fetch;
    expect(toast.items.map((item) => item.message)).toContain(IepText.GOAL_ADDED);
  });

  it("sends the points in order with no short term goal when it is written on its own", async () => {
    await open();
    await goalBox();
    const sentTo = baseMockApi({ [DESIGN]: [ok(iepDesign())], [iepGoalsPath(PLAN_ID)]: [{ status: 201, body: { data: iepDesign({ version: 2 }) } }], [PLANS]: [ok({ items: [] })] });

    await write(await goalBox(), "Greets a classmate");
    await userEvent.click(screen.getAllByRole("button", { name: IepGoalPageText.ADD_POINT })[0]!);
    await write(await goalBox(2), "Waits for a turn");
    await write(await strategyBox(), "Picture cards");
    await userEvent.click(screen.getByRole("button", { name: IepGoalPageText.SAVE }));

    await vi.waitFor(() => expect(calls(sentTo, "POST")).toHaveLength(1));
    expect(sent(sentTo, "POST")).toEqual({ goal_points: ["Greets a classmate", "Waits for a turn"], strategy_points: ["Picture cards"], short_goal_id: null });
  });

  it("takes a point of a thousand letters, counts it and the whole, and refuses points that together do not fit the column", async () => {
    await open();
    const box = await goalBox();
    expect(box).toHaveAttribute("maxlength", String(LIMITS.IEP_GOAL_POINT_MAX));
    await write(box, "a".repeat(900));
    expect(screen.getByText(`900/${LIMITS.IEP_GOAL_POINT_MAX}`)).toBeInTheDocument();
    await userEvent.click(screen.getAllByRole("button", { name: IepGoalPageText.ADD_POINT })[0]!);
    await write(await goalBox(2), "b".repeat(900));
    await userEvent.click(screen.getAllByRole("button", { name: IepGoalPageText.ADD_POINT })[0]!);
    await write(await goalBox(3), "c".repeat(900));

    expect(await screen.findByText(IepFormText.GOAL_TOO_LONG)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: IepGoalPageText.SAVE })).toBeDisabled();
  });

  it("takes a point away with its icon and stops adding at the most", async () => {
    await open();
    await goalBox();
    for (let i = 1; i < LIMITS.IEP_POINTS_MAX; i += 1) await userEvent.click(screen.getAllByRole("button", { name: IepGoalPageText.ADD_POINT })[0]!);
    expect(await goalBox(LIMITS.IEP_POINTS_MAX)).toBeInTheDocument();

    await userEvent.click(screen.getAllByRole("button", { name: new RegExp(`^${IepGoalPageText.REMOVE_POINT}`) })[0]!);

    expect(screen.queryByLabelText(`${IepFormText.GOAL_LABEL} ${IepGoalPageText.POINT} ${LIMITS.IEP_POINTS_MAX}`)).toBeNull();
  });

  it("lists the short term goals of the IEP of the semester that holds the week, and filling from one writes the goal, the strategy and the link", async () => {
    await open();

    await screen.findByText("Follows two to three steps in a small group");
    expect(screen.getByText("1.1")).toBeInTheDocument();
    expect(screen.getByText(/2 strategies/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Follows two to three steps/ }));

    expect(await goalBox()).toHaveValue("Follows two to three steps in a small group");
    expect(await strategyBox(1)).toHaveValue("Self-Monitoring: The teacher trains a checklist.");
    expect(await strategyBox(2)).toHaveValue("Visual Supports: Short written steps.");
    expect(screen.getByText(IepGoalPageText.FOLLOWING)).toBeInTheDocument();
    const sentTo = baseMockApi({ [DESIGN]: [ok(iepDesign())], [iepGoalsPath(PLAN_ID)]: [{ status: 201, body: { data: iepDesign({ version: 2 }) } }], [PLANS]: [ok({ items: [] })] });
    await userEvent.click(screen.getByRole("button", { name: IepGoalPageText.SAVE }));

    await vi.waitFor(() => expect(calls(sentTo, "POST")).toHaveLength(1));
    expect(sent(sentTo, "POST")).toEqual({
      goal_points: ["Follows two to three steps in a small group"],
      strategy_points: ["Self-Monitoring: The teacher trains a checklist.", "Visual Supports: Short written steps."],
      short_goal_id: SHORT,
    });
  });

  it("filters the short term goals by what is typed, and Write My Own empties the form and lets go of the link", async () => {
    await open();
    await screen.findByText("Follows two to three steps in a small group");

    await userEvent.type(screen.getByRole("searchbox"), "bigger");
    expect(screen.queryByText("Follows two to three steps in a small group")).toBeNull();
    expect(screen.getByText("Keeps focus in a bigger group")).toBeInTheDocument();
    await userEvent.clear(screen.getByRole("searchbox"));
    await userEvent.click(screen.getByRole("button", { name: /Follows two to three steps/ }));
    expect(await goalBox()).toHaveValue("Follows two to three steps in a small group");

    await userEvent.click(screen.getByRole("button", { name: IepGoalPageText.WRITE_OWN }));

    expect(await goalBox()).toHaveValue("");
    expect(screen.queryByText(IepGoalPageText.FOLLOWING)).toBeNull();
  });

  it("marks a short term goal that another goal of the plan already follows", async () => {
    const taken = iepGoal({ id: OTHER_GOAL, current: iepVersion({ goal_points: ["Already following"], short_goal: { id: SHORT_TWO, number: "1.2" } }) });
    await open(iepDesign({ goals: [taken], supports: [TEACHER] }));

    await screen.findByText("Keeps focus in a bigger group");

    expect(screen.getByText(IepGoalPageText.USED)).toBeInTheDocument();
  });

  it("says there is no IEP of the semester for the week when there is none, and the goal is written on its own", async () => {
    await open(undefined, "", WRITER, { [PROGRAMS]: [ok(programList({ items: [] }))] });

    expect(await screen.findByText(IepGoalPageText.NO_PROGRAM)).toBeInTheDocument();
    expect(await goalBox()).toBeInTheDocument();
  });

  it("goes back to the plan on Cancel and leaves nothing half written", async () => {
    await open();
    await write(await goalBox(), "x");

    await userEvent.click(screen.getByRole("button", { name: IepGoalPageText.CANCEL }));

    expect(goto).toHaveBeenCalledWith(PLAN_ADDRESS);
  });

  it("shows what the server refused and stays on the page", async () => {
    await open();
    await goalBox();
    baseMockApi({ [DESIGN]: [ok(iepDesign())], [iepGoalsPath(PLAN_ID)]: [{ status: 400, body: { errors: "Short term goal not found" } }], [PLANS]: [ok({ items: [] })] });
    await write(await goalBox(), "G");
    await write(await strategyBox(), "S");

    await userEvent.click(screen.getByRole("button", { name: IepGoalPageText.SAVE }));

    expect(await screen.findByText("Short term goal not found")).toBeInTheDocument();
    expect(goto).not.toHaveBeenCalledWith(PLAN_ADDRESS);
  });
});

describe("a new version on the same page", () => {
  const withGoal = (over = {}) => iepDesign({ goals: [iepGoal({ lifecycle_version: 3, ...over })], supports: [TEACHER] });

  it("opens with the goal as it stands, keeps Save Version off until it differs, and sends the version it was read at", async () => {
    await open(withGoal(), `?goal=${GOAL_ID}`);

    expect(await screen.findByRole("heading", { name: IepGoalPageText.VERSION })).toBeInTheDocument();
    expect(await goalBox()).toHaveValue("Greets a classmate by name");
    const save = screen.getByRole("button", { name: IepGoalPageText.SAVE_VERSION });
    expect(save).toBeDisabled();
    const sentTo = baseMockApi({ [DESIGN]: [ok(iepDesign())], [iepGoalVersionsPath(GOAL_ID)]: [ok(iepDesign({ version: 2 }))], [PLANS]: [ok({ items: [] })] });

    await write(await goalBox(), "Greets two classmates");
    expect(save).toBeEnabled();
    await userEvent.click(save);

    await vi.waitFor(() => expect(calls(sentTo, "POST")).toHaveLength(1));
    expect(sent(sentTo, "POST")).toMatchObject({ goal_points: ["Greets two classmates"], expected_lifecycle_version: 3, short_goal_id: null });
    await vi.waitFor(() => expect(goto).toHaveBeenCalledWith(PLAN_ADDRESS));
  });

  it("keeps the link the goal has to its short term goal", async () => {
    await open(withGoal({ current: iepVersion({ short_goal: { id: SHORT, number: "1.1" } }) }), `?goal=${GOAL_ID}`);
    await goalBox();
    await screen.findByText("Keeps focus in a bigger group");
    const sentTo = baseMockApi({ [DESIGN]: [ok(iepDesign())], [iepGoalVersionsPath(GOAL_ID)]: [ok(iepDesign({ version: 2 }))], [PLANS]: [ok({ items: [] })] });

    expect(await screen.findByText(IepGoalPageText.FOLLOWING)).toBeInTheDocument();
    await write(await goalBox(), "Greets two classmates");
    await userEvent.click(screen.getByRole("button", { name: IepGoalPageText.SAVE_VERSION }));

    await vi.waitFor(() => expect(calls(sentTo, "POST")).toHaveLength(1));
    expect(sent(sentTo, "POST").short_goal_id).toBe(SHORT);
  });

  it("goes back to the plan for a goal that is not in it, and for someone who may not write", async () => {
    await open(withGoal(), "?goal=7b3f0000-0000-4000-8000-0000000000ee");
    await vi.waitFor(() => expect(goto).toHaveBeenCalledWith(PLAN_ADDRESS, { replaceState: true }));
    cleanup();
    goto.mockClear();

    await open(iepDesign({ goals: [iepGoal()], can_write: false }), "", READER);
    await vi.waitFor(() => expect(goto).toHaveBeenCalledWith(PLAN_ADDRESS, { replaceState: true }));
  });

  it("reloads the plan and says so when someone changed it first", async () => {
    await open(withGoal(), `?goal=${GOAL_ID}`);
    await goalBox();
    const sentTo = baseMockApi({ [DESIGN]: [ok(iepDesign({ version: 5 }))], [iepGoalVersionsPath(GOAL_ID)]: [{ status: 409, body: { errors: "The IEP was changed by someone else. Reload and try again." } }], [PLANS]: [ok({ items: [] })] });
    void iepGoalPath;

    await write(await goalBox(), "Greets a classmate by name and waves");
    await userEvent.click(screen.getByRole("button", { name: IepGoalPageText.SAVE_VERSION }));

    await vi.waitFor(() => expect(toast.items.map((item) => item.message)).toContain(IepText.STALE));
    expect(sentTo.mock.calls.some(([input]) => String(input).endsWith(iepPlanReadPath(PLAN_ID)) || String(input).endsWith(DESIGN))).toBe(true);
  });
});
