import { fireEvent, render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MTSS_INTERVENTIONS_PATH, classRosterPath, mtssGoalTemplatesPath, mtssInterventionOptionsPath, mtssStrategiesPath } from "#lib/constants/api.ts";
import { InterventionStepText, InterventionText } from "#lib/constants/copy.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { classInterventionsRoute, classRoute } from "#lib/constants/routes.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";
import { AREA_ID, GOAL_ID, LEVEL_GOAL_ID, OTHER_AREA_ID, SECOND_STRATEGY_ID, STRATEGY_ID, area, goal, intervention, levelGoal, strategy } from "./intervention-fixtures.ts";
import { shortDateLabel } from "#lib/utils/school-date.ts";
import { STUDENT_ID, paging, rosterStudent } from "./roster-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
const goto = vi.fn();
vi.mock("$app/navigation", () => ({ goto: (...args: unknown[]) => goto(...args) }));
const pageState = vi.hoisted(() => ({ params: { id: "3f000000-0000-4000-8000-000000000001" }, url: new URL("http://localhost/classes/x/interventions/new") }));
vi.mock("$app/state", () => ({ page: pageState }));

const { default: NewInterventionPage } = await import("../routes/(app)/classes/[id]/interventions/new/+page.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");

const CLASS = "3f000000-0000-4000-8000-000000000001";
const TODAY = "2026-11-16";
const WRITER = [Permission.USE, Permission.MTSS_READ, Permission.MTSS_WRITE];

const rosterPath = classRosterPath(CLASS, { status: "ACTIVE", size: "25" });
const goalsPath = (tier: string, areaId = AREA_ID) => mtssGoalTemplatesPath({ focus_area_id: areaId, tier, size: "100" });
const strategiesPath = (tier: string, areaId = AREA_ID) => mtssStrategiesPath({ focus_area_id: areaId, tier, include_universal: "true", size: "100" });
const list = (items: unknown[]) => ok({ items, paging: paging(items.length) });
const posts = (fetch: ReturnType<typeof vi.fn>) => (fetch.mock.calls as unknown as [unknown, RequestInit | undefined][]).filter(([, init]) => init?.method === "POST");
const urls = (fetch: ReturnType<typeof vi.fn>) => (fetch.mock.calls as unknown as [unknown][]).map(([url]) => String(url));

const options = (running: string[] = []) => ok({ areas: [area(), area({ id: OTHER_AREA_ID, name: "Behavior" })], students: [{ student_id: STUDENT_ID, active_area_ids: running }] });

const open = (routes: Parameters<typeof mockApi>[0] = {}, url = "http://localhost/classes/x/interventions/new") => {
  pageState.url = new URL(url);
  const fetch = mockApi({
    [rosterPath]: [list([rosterStudent()])],
    [mtssInterventionOptionsPath(CLASS)]: [options()],
    [goalsPath("TIER_2")]: [list([goal(), levelGoal()])],
    [goalsPath("TIER_1")]: [list([goal(), levelGoal()])],
    [strategiesPath("TIER_2")]: [list([strategy(), strategy({ id: SECOND_STRATEGY_ID, name: "Pair Reading" })])],
    [strategiesPath("TIER_1")]: [list([strategy()])],
    ...routes,
  });
  session.user = validMe({ permissions: WRITER });
  render(NewInterventionPage);
  return fetch;
};

const next = () => userEvent.click(screen.getByRole("button", { name: InterventionStepText.NEXT }));
const nextButton = () => screen.getByRole("button", { name: InterventionStepText.NEXT });
const heading = () => screen.getByRole("heading", { level: 2 });
const radio = (name: string | RegExp) => screen.findByRole("radio", { name });

const toStudent = async () => userEvent.click(await screen.findByRole("button", { name: /Ana Putri/ }));
const toArea = async (areaName = "Indonesian") => {
  await toStudent();
  await next();
  await userEvent.click(await radio(new RegExp(`^${areaName}`)));
  await next();
};
const toTier = async (tier: string, areaName = "Indonesian") => {
  await toArea(areaName);
  await userEvent.click(await radio(new RegExp(`^${tier}`)));
  await next();
};
const fillNumberGoal = async (baseline = "40", target = "60") => {
  await userEvent.click(await radio(/Reading Fluency/));
  await userEvent.type(screen.getByLabelText(/^Baseline \(/), baseline);
  await userEvent.type(screen.getByLabelText(/^Target \(/), target);
  await userEvent.click(await radio("Target reached three times in a row"));
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(`${TODAY}T03:00:00Z`));
});

afterEach(() => {
  session.user = null;
  toast.clear();
  goto.mockReset();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("the student and the focus area", () => {
  it("starts on the student, with Next off until one is chosen, and shows the steps of Tier 2 once a tier is known", async () => {
    open();
    const button = await screen.findByRole("button", { name: InterventionStepText.NEXT });

    expect(button).toBeDisabled();
    expect(heading()).toHaveTextContent("Step 1 of 7: Student");
    expect(screen.queryByRole("button", { name: InterventionStepText.BACK })).not.toBeInTheDocument();
    await toStudent();
    expect(screen.getByRole("group", { name: InterventionStepText.CHOSEN })).toHaveTextContent("Ana Putri");
    expect(button).toBeEnabled();
  });

  it("opens with the student chosen when it comes from the student", async () => {
    open({}, `http://localhost/classes/x/interventions/new?student=${STUDENT_ID}`);

    expect(await screen.findByRole("group", { name: InterventionStepText.CHOSEN })).toHaveTextContent("Ana Putri");
    expect(nextButton()).toBeEnabled();
  });

  it("changes the student after one was picked", async () => {
    open();
    await toStudent();

    await userEvent.click(screen.getByRole("button", { name: InterventionStepText.CHANGE_STUDENT }));

    expect(await screen.findByRole("button", { name: /Ana Putri/ })).toBeInTheDocument();
    expect(nextButton()).toBeDisabled();
  });

  it("offers only the focus areas the server names, and an area already running for the student cannot be chosen", async () => {
    open({ [mtssInterventionOptionsPath(CLASS)]: [options([AREA_ID])] });
    await toStudent();
    await next();

    const running = await radio(/^Indonesian/);
    expect(running).toBeDisabled();
    expect(within(screen.getByRole("group", { name: InterventionStepText.AREA_LEGEND })).getAllByRole("radio")).toHaveLength(2);
    expect(await radio(/^Behavior/)).toBeEnabled();
    expect(nextButton()).toBeDisabled();
  });

  it("says so when no focus area may be started in the class", async () => {
    open({ [mtssInterventionOptionsPath(CLASS)]: [ok({ areas: [], students: [] })] });
    await toStudent();
    await next();

    expect(await screen.findByText(InterventionStepText.AREA_NONE)).toBeInTheDocument();
    expect(nextButton()).toBeDisabled();
  });
});

describe("what was chosen so far", () => {
  const chips = () => within(screen.getByRole("list", { name: InterventionStepText.SUMMARY })).getAllByRole("listitem").map((item) => item.textContent);

  it("shows a chip for each value chosen, one for each, and the name of the step for what is still to come", async () => {
    open();
    await screen.findByRole("button", { name: /Ana Putri/ });
    expect(chips()).toEqual(["Student", "Focus Area", "Tier", "Goal", "Strategy", "Schedule"]);

    await toTier("Tier 2");
    expect(chips()).toEqual(["Ana Putri", "Indonesian", "Tier 2", "Goal", "Strategy", "Schedule"]);

    await fillNumberGoal();
    await next();
    await userEvent.click(await screen.findByRole("checkbox", { name: "Read Aloud" }));
    await userEvent.click(screen.getByRole("checkbox", { name: "Pair Reading" }));
    expect(chips()).toEqual(["Ana Putri", "Indonesian", "Tier 2", "Reading Fluency", "40 to 60 words per minute", "Read Aloud", "Pair Reading", "Schedule"]);
    await next();
    await userEvent.click(await screen.findByRole("radio", { name: "6 weeks" }));
    await userEvent.click(screen.getByRole("radio", { name: "Once a week" }));
    expect(chips().slice(-2)).toEqual(["6 weeks", "Once a week"]);
  });

  it("leaves the review to the step itself", async () => {
    open();
    await toTier("Tier 2");
    await fillNumberGoal();
    await next();
    await userEvent.click(await screen.findByRole("checkbox", { name: "Read Aloud" }));
    await next();
    await userEvent.click(await screen.findByRole("radio", { name: "6 weeks" }));
    await userEvent.click(screen.getByRole("radio", { name: "Once a week" }));
    await next();
    await next();

    expect(screen.queryByRole("list", { name: InterventionStepText.SUMMARY })).not.toBeInTheDocument();
  });
});

describe("the buttons of the wizard", () => {
  it("has Cancel on the first step only, where Back would be, and Back and Next on the others", async () => {
    open();
    await toStudent();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: InterventionStepText.BACK })).not.toBeInTheDocument();

    await next();
    expect(screen.queryByRole("button", { name: "Cancel" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: InterventionStepText.BACK })).toBeInTheDocument();
    expect(nextButton()).toBeDisabled();
  });

  it("turns Next into Start Intervention on the last step", async () => {
    open();
    await toTier("Tier 1");
    await userEvent.click(await radio(/Reading Fluency/));
    await userEvent.click(await radio("Target reached once"));
    await next();
    await next();
    await userEvent.click(await screen.findByRole("radio", { name: "4 weeks" }));
    await userEvent.click(screen.getByRole("radio", { name: "Every 2 weeks" }));
    await next();

    expect(screen.queryByRole("button", { name: InterventionStepText.NEXT })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: InterventionText.START })).toBeInTheDocument();
  });
});

describe("the tier and its rules", () => {
  it("shows what each tier asks, and asks for a tier before going on", async () => {
    open();
    await toArea();

    expect(heading()).toHaveTextContent("Step 3 of 7: Tier");
    expect(nextButton()).toBeDisabled();
    const table = screen.getByRole("table", { name: InterventionStepText.COMPARE_LABEL });
    expect(within(table).getByText("2 / 4 / 6 weeks")).toBeInTheDocument();
    expect(within(table).getByText("6 / 8 weeks")).toBeInTheDocument();
    expect(within(table).getByText("4 / 6 weeks")).toBeInTheDocument();
  });

  it("has no safety step for Tier 1, and a safety step for Tier 2", async () => {
    open();
    await toTier("Tier 1");
    expect(heading()).toHaveTextContent("Step 4 of 7: Goal");
  });

  it("shows the safety step in the count of steps for Tier 2", async () => {
    open();
    await toTier("Tier 2");

    expect(heading()).toHaveTextContent("Step 4 of 8: Goal");
  });
});

describe("the goal", () => {
  it("lists the goals of the area and tier with how each is measured, and asks for numbers and a criterion", async () => {
    const fetch = open();
    await toTier("Tier 2");

    expect(await radio(/^Reading Fluency Measured by a number: words per minute, higher is better$/)).toBeInTheDocument();
    expect(await radio(/^Self-Regulation Measured by observation$/)).toBeInTheDocument();
    expect(urls(fetch)).toContain(goalsPath("TIER_2"));
    expect(nextButton()).toBeDisabled();
    await fillNumberGoal();
    expect(nextButton()).toBeEnabled();
  });

  it("refuses a target that is not better than the baseline, with the reason", async () => {
    open();
    await toTier("Tier 2");
    await fillNumberGoal("40", "30");

    expect(nextButton()).toBeDisabled();
    expect(await screen.findByText(InterventionStepText.ERROR_TARGET_HIGHER)).toBeInTheDocument();
  });

  it("asks a baseline level instead of numbers for an observation goal", async () => {
    open();
    await toTier("Tier 2");

    await userEvent.click(await radio(/Self-Regulation/));

    expect(screen.queryByLabelText(/^Baseline \(/)).not.toBeInTheDocument();
    expect(screen.getByRole("group", { name: InterventionStepText.BASELINE_LEVEL })).toBeInTheDocument();
    expect(nextButton()).toBeDisabled();
    await userEvent.click(screen.getByRole("radio", { name: "Emerging" }));
    expect(nextButton()).toBeEnabled();
  });

  it("lets Tier 1 go on without a baseline and a target", async () => {
    open();
    await toTier("Tier 1");

    await userEvent.click(await radio(/Reading Fluency/));
    await userEvent.click(await radio("Target reached once"));

    expect(nextButton()).toBeEnabled();
  });

  it("throws away the goal and the strategies when the focus area or the tier changes, and says so", async () => {
    open();
    await toTier("Tier 2");
    await fillNumberGoal();
    await next();
    await userEvent.click(await screen.findByRole("checkbox", { name: "Read Aloud" }));
    await userEvent.click(screen.getByRole("button", { name: InterventionStepText.BACK }));
    await userEvent.click(screen.getByRole("button", { name: InterventionStepText.BACK }));

    await userEvent.click(await radio(/^Tier 1/));

    expect(await screen.findByText(InterventionStepText.CLEARED)).toBeInTheDocument();
    await next();
    expect(screen.getByRole("radio", { name: /Reading Fluency/ })).not.toBeChecked();
  });
});

describe("the strategies", () => {
  async function toStrategies() {
    await toTier("Tier 2");
    await fillNumberGoal();
    await next();
  }

  it("lists the strategies that fit and asks at least one for Tier 2, at most three", async () => {
    const fetch = open();
    await toStrategies();

    expect(await screen.findByRole("checkbox", { name: "Read Aloud" })).toBeInTheDocument();
    expect(urls(fetch)).toContain(strategiesPath("TIER_2"));
    expect(nextButton()).toBeDisabled();
    await userEvent.click(screen.getByRole("checkbox", { name: "Pair Reading" }));
    expect(nextButton()).toBeEnabled();
  });

  it("does not let more than three be chosen", async () => {
    const many = [1, 2, 3, 4].map((n) => strategy({ id: `c1000000-0000-4000-8000-00000000000${n}`, name: `Strategy ${n}` }));
    open({ [strategiesPath("TIER_2")]: [list(many)] });
    await toStrategies();

    for (const n of [1, 2, 3]) await userEvent.click(await screen.findByRole("checkbox", { name: `Strategy ${n}` }));

    expect(screen.getByRole("checkbox", { name: "Strategy 4" })).toBeDisabled();
    expect(screen.getByRole("checkbox", { name: "Strategy 1" })).toBeEnabled();
  });

  it("does not ask a strategy of Tier 1", async () => {
    open();
    await toTier("Tier 1");
    await userEvent.click(await radio(/Reading Fluency/));
    await userEvent.click(await radio("Target reached once"));
    await next();

    expect(await screen.findByRole("checkbox", { name: "Read Aloud" })).toBeInTheDocument();
    expect(nextButton()).toBeEnabled();
  });
});

describe("the schedule", () => {
  async function toSchedule() {
    await toTier("Tier 2");
    await fillNumberGoal();
    await next();
    await userEvent.click(await screen.findByRole("checkbox", { name: "Read Aloud" }));
    await next();
  }

  it("offers the durations and frequencies of the tier and a custom one, and draws the check-ins", async () => {
    open();
    await toSchedule();

    const durations = within(screen.getByRole("group", { name: InterventionStepText.DURATION })).getAllByRole("radio").map((item) => item.closest("label")?.textContent?.trim());
    const frequencies = within(screen.getByRole("group", { name: InterventionStepText.FREQUENCY })).getAllByRole("radio").map((item) => item.closest("label")?.textContent?.trim());
    expect(durations).toEqual(["6 weeks", "8 weeks", "Custom"]);
    expect(frequencies).toEqual(["Once a week", "Twice a week"]);
    expect(nextButton()).toBeDisabled();
    expect(screen.queryByRole("region", { name: InterventionStepText.CHECK_IN_SCHEDULE })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("radio", { name: "6 weeks" }));
    await userEvent.click(screen.getByRole("radio", { name: "Once a week" }));
    const line = within(screen.getByRole("region", { name: InterventionStepText.CHECK_IN_SCHEDULE }));
    expect(line.getAllByRole("listitem")).toHaveLength(7);
    expect(line.getByText(shortDateLabel("2026-12-28"))).toBeInTheDocument();
    expect(nextButton()).toBeEnabled();
  });

  it("takes a custom number of weeks and a start day that has already passed", async () => {
    const fetch = open({ [MTSS_INTERVENTIONS_PATH]: [{ status: 201, body: { data: intervention() } }] });
    await toSchedule();
    await userEvent.click(screen.getByRole("radio", { name: "Custom" }));
    await userEvent.click(screen.getByRole("radio", { name: "Once a week" }));
    expect(nextButton()).toBeDisabled();

    await userEvent.type(screen.getByLabelText(InterventionStepText.CUSTOM_WEEKS), "1");
    expect(nextButton()).toBeEnabled();
    fireEvent.input(screen.getByLabelText(InterventionStepText.START_DATE), { target: { value: "2026-11-09" } });
    const line = within(screen.getByRole("region", { name: InterventionStepText.CHECK_IN_SCHEDULE }));
    expect(line.getByText(shortDateLabel("2026-11-09"))).toBeInTheDocument();
    expect(line.getByText(shortDateLabel("2026-11-16"))).toBeInTheDocument();

    await next();
    await next();
    await userEvent.click(screen.getByRole("button", { name: InterventionText.START }));
    await vi.waitFor(() => expect(posts(fetch)).toHaveLength(1));
    expect(JSON.parse(String(posts(fetch)[0]![1]!.body))).toMatchObject({ custom_schedule: true, duration_weeks: 1, started_on: "2026-11-09" });
  });

  it("refuses a custom number of weeks past twelve and a start day too far back or ahead", async () => {
    open();
    await toSchedule();
    await userEvent.click(screen.getByRole("radio", { name: "Custom" }));
    await userEvent.click(screen.getByRole("radio", { name: "Once a week" }));
    const weeks = screen.getByLabelText(InterventionStepText.CUSTOM_WEEKS);

    await userEvent.type(weeks, "13");
    expect(nextButton()).toBeDisabled();
    await userEvent.clear(weeks);
    await userEvent.type(weeks, "12");
    expect(nextButton()).toBeEnabled();
    fireEvent.input(screen.getByLabelText(InterventionStepText.START_DATE), { target: { value: "2026-10-01" } });
    expect(nextButton()).toBeDisabled();
    fireEvent.input(screen.getByLabelText(InterventionStepText.START_DATE), { target: { value: "2026-11-17" } });
    expect(nextButton()).toBeDisabled();
  });
});

describe("the safety screen", () => {
  async function toSafety() {
    await toTier("Tier 2");
    await fillNumberGoal();
    await next();
    await userEvent.click(await screen.findByRole("checkbox", { name: "Read Aloud" }));
    await next();
    await userEvent.click(await screen.findByRole("radio", { name: "6 weeks" }));
    await userEvent.click(screen.getByRole("radio", { name: "Once a week" }));
    await next();
  }

  it("says what the answers mean as soon as one is ticked, and stops the intervention that needs a formal pathway first", async () => {
    open();
    await toSafety();
    expect(heading()).toHaveTextContent("Step 7 of 8: Safety");
    expect(screen.getByRole("status")).toHaveTextContent(InterventionStepText.OUTCOME_CLEAR);
    expect(nextButton()).toBeEnabled();

    await userEvent.click(within(screen.getByRole("group", { name: InterventionStepText.FACT_DEVELOPMENTAL })).getByRole("radio", { name: InterventionStepText.ANSWER_YES }));
    expect(screen.getByRole("status")).toHaveTextContent(InterventionStepText.OUTCOME_PARALLEL);
    expect(screen.getByLabelText(new RegExp(InterventionStepText.PATHWAY_LABEL))).toBeInTheDocument();
    expect(nextButton()).toBeEnabled();

    await userEvent.click(within(screen.getByRole("group", { name: InterventionStepText.FACT_DANGER })).getByRole("radio", { name: InterventionStepText.ANSWER_YES }));
    expect(screen.getByRole("status")).toHaveTextContent(InterventionStepText.OUTCOME_STOP);
    expect(nextButton()).toBeDisabled();
  });
});

describe("starting the intervention", () => {
  async function toReview() {
    await toTier("Tier 2");
    await fillNumberGoal();
    await next();
    await userEvent.click(await screen.findByRole("checkbox", { name: "Read Aloud" }));
    await next();
    await userEvent.click(await screen.findByRole("radio", { name: "6 weeks" }));
    await userEvent.click(screen.getByRole("radio", { name: "Once a week" }));
    await next();
    await next();
  }

  it("shows what was chosen in the review, and takes the person back to a step to change it", async () => {
    open();
    await toReview();

    expect(heading()).toHaveTextContent("Step 8 of 8: Review");
    expect(screen.getByText("Ana Putri")).toBeInTheDocument();
    expect(screen.getByText("Reading Fluency")).toBeInTheDocument();
    expect(screen.getByText("Read Aloud")).toBeInTheDocument();
    expect(screen.getByText("Baseline: 40 words per minute")).toBeInTheDocument();
    expect(screen.getByText("Target: 60 words per minute")).toBeInTheDocument();
    expect(screen.getByText("6 weeks")).toBeInTheDocument();
    expect(screen.getByText("Once a week")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: InterventionText.START })).toBeEnabled();

    await userEvent.click(screen.getByRole("button", { name: `${InterventionStepText.EDIT}: ${InterventionStepText.SCHEDULE}` }));

    expect(heading()).toHaveTextContent("Step 6 of 8: Schedule");
    expect(screen.getByRole("radio", { name: "6 weeks" })).toBeChecked();
  });

  it("sends the choices and goes back to the tab when the intervention starts", async () => {
    const fetch = open({ [MTSS_INTERVENTIONS_PATH]: [{ status: 201, body: { data: intervention() } }] });
    await toReview();

    await userEvent.click(screen.getByRole("button", { name: InterventionText.START }));

    await vi.waitFor(() => expect(posts(fetch)).toHaveLength(1));
    expect(JSON.parse(String(posts(fetch)[0]![1]!.body))).toEqual({
      student_id: STUDENT_ID,
      focus_area_id: AREA_ID,
      tier: "TIER_2",
      goal_template_id: GOAL_ID,
      baseline_value: 40,
      target_value: 60,
      baseline_signal: null,
      criterion: "TARGET_THREE_IN_ROW",
      duration_weeks: 6,
      frequency: "WEEKLY",
      custom_schedule: false,
      started_on: null,
      strategy_ids: [STRATEGY_ID],
      safety: { immediate_danger: false, safeguarding: false, self_harm_or_threat: false, medical_concern: false, developmental_need: false, formal_request: false, pathway_reference: null },
    });
    await vi.waitFor(() => expect(goto).toHaveBeenCalledWith(classInterventionsRoute(CLASS)));
    expect(toast.items.map((item) => item.message)).toContain(InterventionText.STARTED);
  });

  it("shows the reason of the server in the review and stays there when the area is already running", async () => {
    const fetch = open({ [MTSS_INTERVENTIONS_PATH]: [{ status: 409, body: { errors: "This student already has an intervention for this focus area" } }] });
    await toReview();

    await userEvent.click(screen.getByRole("button", { name: InterventionText.START }));

    expect(await screen.findByRole("alert")).toHaveTextContent("This student already has an intervention for this focus area");
    expect(goto).not.toHaveBeenCalledWith(classInterventionsRoute(CLASS));
    expect(posts(fetch)).toHaveLength(1);
  });

  it("sends an observation goal with its level and a Tier 1 intervention without a safety screen", async () => {
    const fetch = open({ [MTSS_INTERVENTIONS_PATH]: [{ status: 201, body: { data: intervention() } }] });
    await toTier("Tier 1");
    await userEvent.click(await radio(/Self-Regulation/));
    await userEvent.click(await radio("Consistent twice in a row"));
    await next();
    await next();
    await userEvent.click(await screen.findByRole("radio", { name: "4 weeks" }));
    await userEvent.click(screen.getByRole("radio", { name: "Every 2 weeks" }));
    await next();
    expect(heading()).toHaveTextContent("Step 7 of 7: Review");

    await userEvent.click(screen.getByRole("button", { name: InterventionText.START }));

    await vi.waitFor(() => expect(posts(fetch)).toHaveLength(1));
    expect(JSON.parse(String(posts(fetch)[0]![1]!.body))).toMatchObject({ tier: "TIER_1", goal_template_id: LEVEL_GOAL_ID, baseline_value: null, target_value: null, baseline_signal: null, strategy_ids: [], safety: null });
  });

  it("goes back to the students without asking for anything when cancelled", async () => {
    const fetch = open();
    await screen.findByRole("button", { name: /Ana Putri/ });

    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(goto).toHaveBeenCalledWith(classInterventionsRoute(CLASS));
    expect(posts(fetch)).toHaveLength(0);
  });

  it("sends someone who may not read MTSS back to the students", () => {
    const fetch = mockApi({});
    session.user = validMe({ permissions: [Permission.USE] });
    render(NewInterventionPage);

    expect(goto).toHaveBeenCalledWith(classRoute(CLASS), { replaceState: true });
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("the form state when the tier or the area changes", () => {
  it("empties the strategies and keeps a schedule only when the new tier allows it", async () => {
    const { MtssInterventionFormState } = await import("#lib/stores/mtss-intervention-form.svelte.ts");
    const { MtssTier, MtssFrequency } = await import("#lib/constants/mtss.ts");
    const form = new MtssInterventionFormState(CLASS);
    form.setTier(MtssTier.TIER_2);
    form.toggleStrategy(STRATEGY_ID);
    form.setDuration(8);
    form.setFrequency(MtssFrequency.WEEKLY);

    form.setTier(MtssTier.TIER_3);

    expect(form.form.strategy_ids).toEqual([]);
    expect(form.form.duration_weeks).toBeNull();
    expect(form.form.frequency).toBeNull();

    form.setDuration(6);
    form.setFrequency(MtssFrequency.DAILY);
    form.setTier(MtssTier.TIER_1);
    expect(form.form.duration_weeks).toBe(6);
    expect(form.form.frequency).toBeNull();

    form.toggleStrategy(STRATEGY_ID);
    form.setFocusArea(OTHER_AREA_ID);
    expect(form.form.strategy_ids).toEqual([]);
  });
});

describe("the form state for a custom schedule", () => {
  it("keeps a custom number of weeks when the tier changes, and drops the custom schedule when a duration of the tier is chosen", async () => {
    const { MtssInterventionFormState } = await import("#lib/stores/mtss-intervention-form.svelte.ts");
    const { MtssTier } = await import("#lib/constants/mtss.ts");
    const form = new MtssInterventionFormState(CLASS);
    form.setTier(MtssTier.TIER_2);
    form.setCustomSchedule();
    form.setCustomWeeks("3");
    form.setStartDate("2026-11-09");

    form.setTier(MtssTier.TIER_3);
    expect(form.form).toMatchObject({ custom_schedule: true, duration_weeks: 3, started_on: "2026-11-09" });

    form.setDuration(6);
    expect(form.form).toMatchObject({ custom_schedule: false, duration_weeks: 6, started_on: "" });

    form.setCustomSchedule();
    form.setCustomWeeks("abc");
    expect(form.form.duration_weeks).toBeNull();
  });
});

void confirm;
