import { fireEvent, render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MTSS_INTERVENTIONS_PATH, classRosterPath, mtssGoalTemplatesPath, mtssInterventionOptionsPath, mtssStrategiesPath } from "#lib/constants/api.ts";
import { InterventionStepText, InterventionText } from "#lib/constants/copy.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { classInterventionsRoute, classRoute } from "#lib/constants/routes.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import { shortDateLabel } from "#lib/utils/school-date.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";
import { AREA_ID, GOAL_ID, LEVEL_GOAL_ID, OTHER_AREA_ID, SECOND_STRATEGY_ID, STRATEGY_ID, area, goal, intervention, levelGoal, strategy } from "./intervention-fixtures.ts";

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

const rosterPath = classRosterPath(CLASS, { status: "ACTIVE", page: "1", size: "10" });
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

const startButton = () => screen.getByRole("button", { name: InterventionText.START });
const radio = (name: string | RegExp) => screen.findByRole("radio", { name });
const sectionNames = () => screen.getAllByRole("heading", { level: 2 }).map((item) => item.textContent);

const studentRadio = (name = "Ana Putri") => screen.findByRole("radio", { name });
const chooseStudent = async (name = "Ana Putri") => userEvent.click(await studentRadio(name));
const chooseArea = async (name = "Indonesian") => userEvent.click(await radio(new RegExp(`^${name}`)));
const chooseTier = async (tier: string) => userEvent.click(await radio(new RegExp(`^${tier}`)));
const fillNumberGoal = async (baseline = "40", target = "60") => {
  await userEvent.click(await radio(/Reading Fluency/));
  await userEvent.type(screen.getByLabelText(/^Baseline \(/), baseline);
  await userEvent.type(screen.getByLabelText(/^Target \(/), target);
  await userEvent.click(await radio("Target reached three times in a row"));
};
const chooseSchedule = async (weeks = "6 weeks", frequency = "Once a week") => {
  await userEvent.click(await radio(weeks));
  await userEvent.click(screen.getByRole("radio", { name: frequency }));
};
// A whole Tier 2 form that is right, apart from nothing.
const fillTier2 = async () => {
  await chooseStudent();
  await chooseArea();
  await chooseTier("Tier 2");
  await fillNumberGoal();
  await userEvent.click(await screen.findByRole("checkbox", { name: "Read Aloud" }));
  await chooseSchedule();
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

describe("the form as it opens", () => {
  it("is one page of parts in order, with Start off, Cancel only, and the parts that wait saying what they wait for", async () => {
    open();
    await studentRadio();

    expect(sectionNames()).toEqual(["Student", "Focus Area", "Tier", "Goal", "Strategy", "Schedule"]);
    expect(screen.getByText(InterventionStepText.NEED_STUDENT)).toBeInTheDocument();
    expect(screen.getByText(InterventionStepText.NEED_AREA)).toBeInTheDocument();
    expect(screen.getAllByText(InterventionStepText.NEED_AREA_TIER)).toHaveLength(2);
    expect(screen.getByText(InterventionStepText.NEED_TIER)).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /^Indonesian/ })).toBeDisabled();
    expect(screen.getByRole("radio", { name: /^Tier 2/ })).toBeDisabled();
    expect(startButton()).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Back" })).not.toBeInTheDocument();
  });

  it("opens with the student chosen when it comes from the student", async () => {
    open({}, `http://localhost/classes/x/interventions/new?student=${STUDENT_ID}`);

    expect(await studentRadio()).toBeChecked();
  });

  it("changes the student by choosing another in the table", async () => {
    open({ [rosterPath]: [list([rosterStudent(), rosterStudent({ id: "5d000000-0000-4000-8000-000000000009", full_name: "Bima Aditya" })])] });
    await chooseStudent();
    expect(await studentRadio()).toBeChecked();

    await chooseStudent("Bima Aditya");

    expect(await studentRadio("Bima Aditya")).toBeChecked();
    expect(await studentRadio()).not.toBeChecked();
  });

  it("goes back to the tab without asking for anything when cancelled", async () => {
    const fetch = open();
    await studentRadio();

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

describe("what must be filled in", () => {
  const starred = () => screen.getAllByRole("heading", { level: 2 }).filter((item) => item.classList.contains("required")).map((item) => item.textContent);

  it("stars the parts that are always asked, and a strategy only when the tier asks for one", async () => {
    open();
    await chooseStudent();
    await chooseArea();
    expect(starred()).toEqual(["Student", "Focus Area", "Tier", "Goal"]);
    expect(screen.getByText(InterventionStepText.REQUIRED_NOTE)).toBeInTheDocument();

    await chooseTier("Tier 2");
    expect(starred()).toEqual(["Student", "Focus Area", "Tier", "Goal", "Strategy"]);

    await chooseTier("Tier 1");
    expect(starred()).toEqual(["Student", "Focus Area", "Tier", "Goal"]);
  });

  it("stars the baseline and the target when the tier asks for them, the criterion, and the schedule", async () => {
    open();
    await chooseStudent();
    await chooseArea();
    await chooseTier("Tier 2");
    await userEvent.click(await radio(/Reading Fluency/));

    expect(screen.getByLabelText(/^Baseline \(/)).toHaveAttribute("aria-required", "true");
    expect(screen.getByLabelText(/^Target \(/)).toHaveAttribute("aria-required", "true");
    for (const legend of [InterventionStepText.CRITERION, InterventionStepText.DURATION, InterventionStepText.FREQUENCY]) {
      expect(within(screen.getByRole("group", { name: legend })).getByText(legend)).toHaveClass("required");
    }

    await chooseTier("Tier 1");
    await userEvent.click(await radio(/Reading Fluency/));
    expect(screen.getByLabelText(/^Baseline \(/)).not.toHaveAttribute("aria-required");
  });
});

describe("the focus area and the tier", () => {
  it("offers only the focus areas the server names, and one already running for the student cannot be chosen", async () => {
    open({ [mtssInterventionOptionsPath(CLASS)]: [options([AREA_ID])] });
    await chooseStudent();

    expect(await radio(/^Indonesian/)).toBeDisabled();
    expect(within(screen.getByRole("group", { name: InterventionStepText.AREA_LEGEND })).getAllByRole("radio")).toHaveLength(2);
    expect(await radio(/^Behavior/)).toBeEnabled();
  });

  it("says so when no focus area may be started in the class", async () => {
    open({ [mtssInterventionOptionsPath(CLASS)]: [ok({ areas: [], students: [] })] });
    await chooseStudent();

    expect(await screen.findByText(InterventionStepText.AREA_NONE)).toBeInTheDocument();
  });

  it("shows what the chosen tier asks, and the safety screen for Tier 2 and 3 only", async () => {
    open();
    await chooseStudent();
    await chooseArea();
    expect(screen.queryByLabelText(InterventionStepText.COMPARE_LABEL)).not.toBeInTheDocument();

    await chooseTier("Tier 2");
    const rules = within(screen.getByLabelText(InterventionStepText.COMPARE_LABEL));
    expect(rules.getByText("6 / 8 weeks")).toBeInTheDocument();
    expect(rules.getByText(InterventionStepText.RULE_SAFETY_YES)).toBeInTheDocument();
    expect(sectionNames()).toContain("Safety Screen");

    await chooseTier("Tier 1");
    expect(within(screen.getByLabelText(InterventionStepText.COMPARE_LABEL)).getByText("2 / 4 / 6 weeks")).toBeInTheDocument();
    expect(sectionNames()).not.toContain("Safety Screen");
  });
});

describe("each part waits for the one before it", () => {
  it("opens the focus area for a student and the tier for a focus area", async () => {
    open();
    await studentRadio();
    expect(screen.getByRole("group", { name: InterventionStepText.AREA_LEGEND })).toBeDisabled();
    expect(screen.getByRole("group", { name: InterventionStepText.TIER_LEGEND })).toBeDisabled();

    await chooseStudent();
    expect(screen.getByRole("group", { name: InterventionStepText.AREA_LEGEND })).toBeEnabled();
    expect(screen.getByRole("group", { name: InterventionStepText.TIER_LEGEND })).toBeDisabled();
    expect(screen.queryByText(InterventionStepText.NEED_STUDENT)).not.toBeInTheDocument();

    await chooseArea();
    expect(screen.getByRole("group", { name: InterventionStepText.TIER_LEGEND })).toBeEnabled();
    expect(screen.queryByText(InterventionStepText.NEED_AREA)).not.toBeInTheDocument();
  });

  it("keeps the student chosen in the table when a search no longer finds them", async () => {
    const bima = rosterStudent({ id: "5d000000-0000-4000-8000-000000000009", full_name: "Bima Aditya" });
    open({ [rosterPath]: [list([rosterStudent(), bima])], [classRosterPath(CLASS, { search: "Bima", status: "ACTIVE", page: "1", size: "10" })]: [list([bima])] });
    await chooseStudent();

    await userEvent.type(screen.getByPlaceholderText(InterventionStepText.SEARCH_PLACEHOLDER), "Bima{Enter}");

    expect(await screen.findByRole("radio", { name: "Bima Aditya" })).not.toBeChecked();
    expect(await studentRadio()).toBeChecked();
  });

  it("pages the students ten at a time and reads the next page from the server", async () => {
    const second = classRosterPath(CLASS, { status: "ACTIVE", page: "2", size: "10" });
    const bima = rosterStudent({ id: "5d000000-0000-4000-8000-000000000009", full_name: "Bima Aditya" });
    const fetch = open({ [rosterPath]: [ok({ items: [rosterStudent()], paging: paging(12, 1, 10) })], [second]: [ok({ items: [bima], paging: paging(12, 2, 10) })] });
    await studentRadio();
    expect(screen.getByText("1 to 1 of 12")).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Next" }));

    expect(await studentRadio("Bima Aditya")).toBeInTheDocument();
    expect(urls(fetch)).toContain(second);
  });

  it("drops the focus area when the student chosen later already has one running there", async () => {
    open({ [rosterPath]: [list([rosterStudent(), rosterStudent({ id: "5d000000-0000-4000-8000-000000000009", full_name: "Bima Aditya" })])], [mtssInterventionOptionsPath(CLASS)]: [ok({ areas: [area()], students: [{ student_id: "5d000000-0000-4000-8000-000000000009", active_area_ids: [AREA_ID] }] })] });
    await chooseStudent();
    await chooseArea();
    expect(await radio(/^Indonesian/)).toBeChecked();

    await chooseStudent("Bima Aditya");

    expect(await radio(/^Indonesian/)).not.toBeChecked();
    expect(screen.getByRole("radio", { name: /^Tier 2/ })).toBeDisabled();
  });
});

describe("the goal", () => {
  it("is read when the focus area and the tier are both chosen, and lists the goals with how each is measured", async () => {
    const fetch = open();
    await chooseStudent();
    await chooseArea();
    expect(urls(fetch)).not.toContain(goalsPath("TIER_2"));
    await chooseTier("Tier 2");

    expect(await radio(/Reading Fluency\s*Measured by a number: words per minute, higher is better/)).toBeInTheDocument();
    expect(await radio(/Self-Regulation\s*Measured by observation/)).toBeInTheDocument();
    expect(urls(fetch)).toContain(goalsPath("TIER_2"));
    expect(urls(fetch)).toContain(strategiesPath("TIER_2"));
  });

  it("refuses a target that is not better than the baseline, with the reason, as soon as it is typed", async () => {
    open();
    await chooseStudent();
    await chooseArea();
    await chooseTier("Tier 2");
    await fillNumberGoal("40", "30");

    expect(await screen.findByText(InterventionStepText.ERROR_TARGET_HIGHER)).toBeInTheDocument();
    expect(startButton()).toBeDisabled();
  });

  it("does not point at a baseline that is still empty", async () => {
    open();
    await chooseStudent();
    await chooseArea();
    await chooseTier("Tier 2");
    await userEvent.click(await radio(/Reading Fluency/));

    expect(screen.queryByText(InterventionStepText.ERROR_NUMBER)).not.toBeInTheDocument();
  });

  it("asks a baseline level instead of numbers for an observation goal", async () => {
    open();
    await chooseStudent();
    await chooseArea();
    await chooseTier("Tier 2");

    await userEvent.click(await radio(/Self-Regulation/));

    expect(screen.queryByLabelText(/^Baseline \(/)).not.toBeInTheDocument();
    expect(screen.getByRole("group", { name: InterventionStepText.BASELINE_LEVEL })).toBeInTheDocument();
  });

  it("throws away the goal and the strategies when the focus area or the tier changes, and says so", async () => {
    open();
    await chooseStudent();
    await chooseArea();
    await chooseTier("Tier 2");
    await fillNumberGoal();
    await userEvent.click(await screen.findByRole("checkbox", { name: "Read Aloud" }));

    await chooseTier("Tier 1");

    expect(await screen.findByText(InterventionStepText.CLEARED)).toBeInTheDocument();
    expect(await radio(/Reading Fluency/)).not.toBeChecked();
    expect(await screen.findByRole("checkbox", { name: "Read Aloud" })).not.toBeChecked();
  });
});

describe("the strategies", () => {
  it("asks at least one for Tier 2 and lets none be chosen for Tier 1", async () => {
    open();
    await chooseStudent();
    await chooseArea();
    await chooseTier("Tier 1");
    await userEvent.click(await radio(/Reading Fluency/));
    await userEvent.click(await radio("Target reached once"));
    await chooseSchedule("4 weeks", "Every 2 weeks");

    expect(await screen.findByRole("checkbox", { name: "Read Aloud" })).toBeInTheDocument();
    expect(startButton()).toBeEnabled();
  });

  it("does not let more than three be chosen", async () => {
    const many = [1, 2, 3, 4].map((n) => strategy({ id: `c1000000-0000-4000-8000-00000000000${n}`, name: `Strategy ${n}` }));
    open({ [strategiesPath("TIER_2")]: [list(many)] });
    await chooseStudent();
    await chooseArea();
    await chooseTier("Tier 2");

    for (const n of [1, 2, 3]) await userEvent.click(await screen.findByRole("checkbox", { name: `Strategy ${n}` }));

    expect(screen.getByRole("checkbox", { name: "Strategy 4" })).toBeDisabled();
    expect(screen.getByRole("checkbox", { name: "Strategy 1" })).toBeEnabled();
  });
});

describe("the schedule", () => {
  it("offers the durations and frequencies of the tier and a custom one, and says when it starts and is reviewed", async () => {
    open();
    await chooseStudent();
    await chooseArea();
    await chooseTier("Tier 2");

    const durations = within(screen.getByRole("group", { name: InterventionStepText.DURATION })).getAllByRole("radio").map((item) => item.closest("label")?.textContent?.trim());
    const frequencies = within(screen.getByRole("group", { name: InterventionStepText.FREQUENCY })).getAllByRole("radio").map((item) => item.closest("label")?.textContent?.trim());
    expect(durations).toEqual(["6 weeks", "8 weeks", "Custom"]);
    expect(frequencies).toEqual(["Once a week", "Twice a week"]);
    expect(screen.queryByText(/^Starts/)).not.toBeInTheDocument();
    await chooseSchedule();
    expect(screen.getByText(`Starts today ${shortDateLabel("2026-11-16")}. Review on ${shortDateLabel("2026-12-28")}.`)).toBeInTheDocument();
  });

  it("takes a custom number of weeks and a start day that has already passed, and sends them", async () => {
    const fetch = open({ [MTSS_INTERVENTIONS_PATH]: [{ status: 201, body: { data: intervention() } }] });
    await chooseStudent();
    await chooseArea();
    await chooseTier("Tier 2");
    await fillNumberGoal();
    await userEvent.click(await screen.findByRole("checkbox", { name: "Read Aloud" }));
    await userEvent.click(await radio("Custom"));
    await userEvent.click(screen.getByRole("radio", { name: "Once a week" }));
    expect(startButton()).toBeDisabled();

    await userEvent.type(screen.getByLabelText(InterventionStepText.CUSTOM_WEEKS), "1");
    fireEvent.input(screen.getByLabelText(InterventionStepText.START_DATE), { target: { value: "2026-11-09" } });
    expect(screen.getByText(`Starts ${shortDateLabel("2026-11-09")}. Review on ${shortDateLabel("2026-11-16")}.`)).toBeInTheDocument();

    await userEvent.click(startButton());
    await vi.waitFor(() => expect(posts(fetch)).toHaveLength(1));
    expect(JSON.parse(String(posts(fetch)[0]![1]!.body))).toMatchObject({ custom_schedule: true, duration_weeks: 1, started_on: "2026-11-09" });
  });

  it("refuses a custom number of weeks past twelve and a start day too far back or ahead", async () => {
    open();
    await fillTier2();
    await userEvent.click(await radio("Custom"));
    const weeks = screen.getByLabelText(InterventionStepText.CUSTOM_WEEKS);

    await userEvent.type(weeks, "13");
    expect(startButton()).toBeDisabled();
    await userEvent.clear(weeks);
    await userEvent.type(weeks, "12");
    expect(startButton()).toBeEnabled();
    fireEvent.input(screen.getByLabelText(InterventionStepText.START_DATE), { target: { value: "2026-10-01" } });
    expect(startButton()).toBeDisabled();
    expect(screen.getByText(InterventionStepText.ERROR_START_DATE)).toBeInTheDocument();
    fireEvent.input(screen.getByLabelText(InterventionStepText.START_DATE), { target: { value: "2026-11-17" } });
    expect(startButton()).toBeDisabled();
  });
});

describe("the safety screen", () => {
  const yes = (fact: string) => userEvent.click(within(screen.getByRole("group", { name: fact })).getByRole("radio", { name: InterventionStepText.ANSWER_YES }));

  it("says what the answers mean as soon as one is given, and stops the intervention that needs a formal pathway first", async () => {
    open();
    await fillTier2();
    expect(screen.getByRole("status")).toHaveTextContent(InterventionStepText.OUTCOME_CLEAR);
    expect(startButton()).toBeEnabled();

    await yes(InterventionStepText.FACT_DEVELOPMENTAL);
    expect(screen.getByRole("status")).toHaveTextContent(InterventionStepText.OUTCOME_PARALLEL);
    expect(screen.getByLabelText(new RegExp(InterventionStepText.PATHWAY_LABEL))).toBeInTheDocument();
    expect(startButton()).toBeEnabled();

    await yes(InterventionStepText.FACT_DANGER);
    expect(screen.getByRole("status")).toHaveTextContent(InterventionStepText.OUTCOME_STOP);
    expect(startButton()).toBeDisabled();
  });
});

describe("starting the intervention", () => {
  it("is on only when every part is right, and sends the choices and goes back to the tab", async () => {
    const fetch = open({ [MTSS_INTERVENTIONS_PATH]: [{ status: 201, body: { data: intervention() } }] });
    await chooseStudent();
    expect(startButton()).toBeDisabled();
    await chooseArea();
    await chooseTier("Tier 2");
    await fillNumberGoal();
    expect(startButton()).toBeDisabled();
    await userEvent.click(await screen.findByRole("checkbox", { name: "Read Aloud" }));
    expect(startButton()).toBeDisabled();
    await chooseSchedule();
    expect(startButton()).toBeEnabled();

    await userEvent.click(startButton());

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

  it("shows the reason of the server and stays on the form when the area is already running", async () => {
    const fetch = open({ [MTSS_INTERVENTIONS_PATH]: [{ status: 409, body: { errors: "This student already has an intervention for this focus area" } }] });
    await fillTier2();

    await userEvent.click(startButton());

    expect(await screen.findByRole("alert")).toHaveTextContent("This student already has an intervention for this focus area");
    expect(goto).not.toHaveBeenCalledWith(classInterventionsRoute(CLASS));
    expect(posts(fetch)).toHaveLength(1);
  });

  it("sends an observation goal with its level and a Tier 1 intervention without a safety screen", async () => {
    const fetch = open({ [MTSS_INTERVENTIONS_PATH]: [{ status: 201, body: { data: intervention() } }] });
    await chooseStudent();
    await chooseArea();
    await chooseTier("Tier 1");
    await userEvent.click(await radio(/Self-Regulation/));
    await userEvent.click(await radio("Consistent twice in a row"));
    await chooseSchedule("4 weeks", "Every 2 weeks");

    await userEvent.click(startButton());

    await vi.waitFor(() => expect(posts(fetch)).toHaveLength(1));
    expect(JSON.parse(String(posts(fetch)[0]![1]!.body))).toMatchObject({ tier: "TIER_1", goal_template_id: LEVEL_GOAL_ID, baseline_value: null, target_value: null, baseline_signal: null, strategy_ids: [], safety: null });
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
