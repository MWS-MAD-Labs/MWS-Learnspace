import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MtssInterventionAction, mtssCheckInPath, mtssCheckInsPath, mtssInterventionActionPath, mtssGoalTemplatePath, mtssInterventionPath, mtssPeoplePath, mtssStrategiesPath } from "#lib/constants/api.ts";
import { CheckInText, InterventionActionText, InterventionDetailText, InterventionHistoryText, InterventionStepText } from "#lib/constants/copy.ts";
import { MtssInterventionStatus, MtssSignal } from "#lib/constants/mtss.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { classRoute } from "#lib/constants/routes.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";
import { CHECK_IN_ID, GOAL_ID, INTERVENTION_ID, AREA_ID, goal, strategy, SECOND_CHECK_IN_ID, SECOND_STRATEGY_ID, STRATEGY_ID, checkIn, intervention, levelGoal, strategyOf } from "./intervention-fixtures.ts";
import { MtssProgressMode } from "#lib/constants/mtss.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
const goto = vi.fn();
vi.mock("$app/navigation", () => ({ goto: (...args: unknown[]) => goto(...args) }));
const CLASS = "3f000000-0000-4000-8000-000000000001";
vi.mock("$app/state", () => ({ page: { params: { id: "3f000000-0000-4000-8000-000000000001", interventionId: "d1000000-0000-4000-8000-000000000001" }, url: new URL("http://localhost/classes/x/interventions/y") } }));

const { default: DetailPage } = await import("../routes/(app)/classes/[id]/interventions/[interventionId]/+page.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");

const READER = [Permission.USE, Permission.MTSS_READ];
const TODAY = "2026-11-16";
const posts = (fetch: ReturnType<typeof vi.fn>, method: string) => (fetch.mock.calls as unknown as [unknown, RequestInit | undefined][]).filter(([, init]) => init?.method === method);
const urls = (fetch: ReturnType<typeof vi.fn>) => (fetch.mock.calls as unknown as [unknown][]).map(([url]) => String(url));
const level = (over = {}) =>
  intervention({
    goal: { template_id: levelGoal().id, title: "Self-Regulation", mode: MtssProgressMode.QUALITATIVE, unit: null, direction: null },
    baseline: { value: null, signal: MtssSignal.EMERGING },
    target_value: null,
    next_check_in_due: TODAY,
    ...over,
  });

// A check-in is due today, unless a test says another day.
const due = (over = {}) => intervention({ next_check_in_due: TODAY, ...over });
const open = (routes: Parameters<typeof mockApi>[0] = {}, made = due(), permissions = READER) => {
  const fetch = mockApi({
    [mtssInterventionPath(INTERVENTION_ID)]: [ok(made)],
    [mtssCheckInsPath(INTERVENTION_ID)]: [ok([checkIn()])],
    ...routes,
  });
  session.user = validMe({ permissions });
  render(DetailPage);
  return fetch;
};
const addButton = () => screen.queryByRole("button", { name: CheckInText.ADD });
const dialog = () => within(screen.getByRole("dialog"));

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

describe("the intervention", () => {
  it("shows what it is, one value to each fact", async () => {
    open();

    const summary = within(await screen.findByRole("group", { name: InterventionDetailText.SUMMARY }));
    expect(summary.getByText("Indonesian")).toBeInTheDocument();
    expect(summary.getByText("Tier 2")).toBeInTheDocument();
    expect(summary.getByText("Active")).toBeInTheDocument();
    const facts = within(screen.getByLabelText(InterventionDetailText.FACTS));
    expect(facts.queryByText("Indonesian")).not.toBeInTheDocument();
    for (const value of ["Rina Wulan", "Reading Fluency", "40 words per minute", "60 words per minute", "3 check-ins done", "6 weeks"]) {
      expect(facts.getByText(value)).toBeInTheDocument();
    }
    expect(facts.queryByText("Measured By")).not.toBeInTheDocument();
    expect(facts.queryByText(/higher is better/)).not.toBeInTheDocument();
  });

  it("tells the day it was resumed after a pause, and nothing for one that was never paused", async () => {
    open({}, due({ resumed_on: "2026-11-12" }));
    expect(await within(await screen.findByLabelText(InterventionDetailText.FACTS)).findByText("12 Nov")).toBeInTheDocument();
    expect(screen.getByText("Resumed On")).toBeInTheDocument();
  });

  it("has no Resumed On for an intervention that was never paused", async () => {
    open();
    await screen.findByLabelText(InterventionDetailText.FACTS);

    expect(screen.queryByText("Resumed On")).not.toBeInTheDocument();
  });

  it("says one check-in, not check-ins, when Tier 1 needs one for Goal Met", async () => {
    open({}, due({ tier: "TIER_1" as never }));

    expect(await screen.findByText("1 check-in done")).toBeInTheDocument();
  });

  it("tells who the student is: the number, the grade, the class, the gender and the special education teachers", async () => {
    open();

    const student = within(await screen.findByRole("region", { name: InterventionDetailText.STUDENT }));
    for (const value of ["Ana Putri", "2401", "Grade 3 Alpha", "Class 3A", "Female", "Guru SE"]) expect(student.getByText(value)).toBeInTheDocument();
  });

  it("tells each strategy with what it is, how long a session takes and whether it works in a group", async () => {
    open({}, due({ strategies: [strategyOf(STRATEGY_ID, "Read Aloud"), strategyOf(SECOND_STRATEGY_ID, "Word Cards", { overview: "Daily word card practice.", duration_minutes: null, group_friendly: false })] }));

    const list = within(await screen.findByRole("region", { name: InterventionDetailText.STRATEGIES }));
    const items = list.getAllByRole("listitem").map((item) => item.textContent?.replace(/\s+/g, " ").trim());
    expect(items).toEqual(["Read Aloud The teacher reads with the student. 15 minutes Group", "Word Cards Daily word card practice. Individual"]);
  });

  it("says nothing was chosen when an intervention has no strategy", async () => {
    open({}, due({ strategies: [] }));

    expect(await screen.findByText(InterventionDetailText.STRATEGIES_NONE)).toBeInTheDocument();
  });

  it("tells the result of the safety screen, when it was done, and the reference of a formal pathway", async () => {
    open({}, due({ safety: { outcome: "PARALLEL_FORMAL_PATHWAY" as never, pathway_reference: "SE-14", completed_at: "2026-11-02T03:00:00.000Z" } }));

    const safety = within(await screen.findByRole("region", { name: InterventionStepText.SAFETY }));
    expect(safety.getByText("Formal Pathway Alongside")).toBeInTheDocument();
    expect(safety.getByText("2 Nov 2026, 10:00")).toBeInTheDocument();
    expect(safety.getByText("SE-14")).toBeInTheDocument();
  });

  it("has no safety section for an intervention that had no screen", async () => {
    open({}, due({ safety: null }));
    await screen.findByLabelText(InterventionDetailText.FACTS);

    expect(screen.queryByRole("region", { name: InterventionStepText.SAFETY })).not.toBeInTheDocument();
  });

  it("marks a next check-in that was due before today as overdue", async () => {
    open({}, intervention({ next_check_in_due: "2026-11-10" }));

    expect(await screen.findByText("Overdue")).toBeInTheDocument();
  });

  it("draws the progress from the check-ins and says it in words", async () => {
    open();

    expect(await screen.findByRole("img", { name: "Baseline 40 words per minute, latest 52 words per minute, target 60 words per minute" })).toBeInTheDocument();
  });

  it("still draws a chart when there is one check-in and no baseline or target", async () => {
    open({}, intervention({ baseline: { value: null, signal: null }, target_value: null, progress: { baseline: null, latest: 45, target: null, unit: "words per minute", direction: null } }));

    expect(await screen.findByRole("img", { name: "latest 45 words per minute" })).toBeInTheDocument();
  });

  it("says there is nothing to draw until a check-in has a result", async () => {
    open({ [mtssCheckInsPath(INTERVENTION_ID)]: [ok([])] });

    expect(await screen.findByText(InterventionDetailText.CHART_NONE)).toBeInTheDocument();
    const rows = within(screen.getByRole("table", { name: InterventionDetailText.HISTORY_CAPTION })).getAllByRole("row").slice(1);
    expect(rows.map((row) => within(row).getAllByRole("cell").slice(0, 3).map((cell) => cell.textContent?.trim()))).toEqual([["9 Nov", "-", "Overdue"], ["16 Nov", "-", "Upcoming"], ["23 Nov", "-", "Upcoming"]]);
  });

  it("lists the check-ins as a plan: each with the day it was due, the day it was written, its result, value, reason, focus, note and author", async () => {
    open({ [mtssCheckInsPath(INTERVENTION_ID)]: [ok([checkIn(), checkIn({ id: SECOND_CHECK_IN_ID, date: "2026-11-12", performed: false, value: null, skip_reason: "STUDENT_ABSENT" as never, weekly_focus: null, note: null, can_edit: false })])] });

    const table = within(await screen.findByRole("table", { name: InterventionDetailText.HISTORY_CAPTION }));
    const rows = table.getAllByRole("row").slice(1);
    const text = (row: HTMLElement) => within(row).getAllByRole("cell").map((cell) => cell.textContent?.trim());
    expect(text(rows[0]!)).toEqual(["9 Nov", "9 Nov", "Done", "45 words per minute", "-", "Continue as planned", "Read two pages without help.", "Rina Wulan", ""]);
    expect(text(rows[1]!).slice(0, 5)).toEqual(["16 Nov", "12 Nov", "Skipped", "-", "Student absent"]);
    expect(within(rows[0]!).getByRole("button", { name: "Edit Check-In 9 Nov" })).toBeInTheDocument();
    expect(within(rows[1]!).queryByRole("button")).not.toBeInTheDocument();
  });

  it("shows the next check-ins to come, the one due today marked, and how many more there are until the review", async () => {
    open();

    const table = within(await screen.findByRole("table", { name: InterventionDetailText.HISTORY_CAPTION }));
    const rows = table.getAllByRole("row").slice(1);
    expect(rows.map((row) => within(row).getAllByRole("cell").slice(0, 3).map((cell) => cell.textContent?.trim()))).toEqual([["9 Nov", "9 Nov", "Done"], ["16 Nov", "-", "Due Today"], ["23 Nov", "-", "Upcoming"], ["30 Nov", "-", "Upcoming"]]);
    expect(screen.getByText("2 more until the review on 14 Dec")).toBeInTheDocument();
  });

  it("has no check-ins to come for an intervention that is paused or has ended", async () => {
    open({}, due({ status: MtssInterventionStatus.PAUSED, next_check_in_due: null }));
    const table = within(await screen.findByRole("table", { name: InterventionDetailText.HISTORY_CAPTION }));

    expect(table.getAllByRole("row").slice(1)).toHaveLength(1);
    expect(screen.queryByText(/more until the review/)).not.toBeInTheDocument();
  });

  it("tells what was done to the plan with who did it and when, and leaves the check-ins to their own table", async () => {
    open({}, due({
      history: [
        { action: "CHECK_IN_RECORDED" as never, at: "2026-11-09T04:00:00.000Z", by: { person_id: "p-owner", name: "Rina Wulan" }, reason: null },
        { action: "INTERVENTION_OWNER_CHANGED" as never, at: "2026-11-05T04:00:00.000Z", by: { person_id: "p-manager", name: "Manager One" }, reason: "Dewi Sari" },
        { action: "INTERVENTION_PAUSED" as never, at: "2026-11-04T04:00:00.000Z", by: { person_id: "p-owner", name: "Rina Wulan" }, reason: "SCHOOL_BREAK" },
        { action: "INTERVENTION_STARTED" as never, at: "2026-11-02T03:00:00.000Z", by: { person_id: "p-owner", name: "Rina Wulan" }, reason: null },
      ],
    }));

    const table = within(await screen.findByRole("table", { name: InterventionHistoryText.CAPTION }));
    const rows = table.getAllByRole("row").slice(1);
    expect(rows.map((row) => within(row).getAllByRole("cell").map((cell) => cell.textContent?.trim()))).toEqual([
      ["5 Nov 2026, 11:00", "Owner changed to Dewi Sari", "Manager One"],
      ["4 Nov 2026, 11:00", "Paused: School break", "Rina Wulan"],
      ["2 Nov 2026, 10:00", "Started", "Rina Wulan"],
    ]);
  });
});

describe("when a check-in can be added", () => {
  const button = async () => screen.findByRole("button", { name: CheckInText.ADD });

  it("waits before the next check-in is due, counts the days on the button itself, and does not open", async () => {
    open({}, intervention({ next_check_in_due: "2026-11-20" }));

    const waiting = await screen.findByRole("button", { name: "Check-In in 4 days" });
    expect(waiting).toBeDisabled();
    expect(screen.queryByText(/^Next check-in is due/)).not.toBeInTheDocument();
    await userEvent.click(waiting);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("counts one day as one day", async () => {
    open({}, intervention({ next_check_in_due: "2026-11-17" }));

    expect(await screen.findByRole("button", { name: "Check-In in 1 day" })).toBeDisabled();
  });

  it("is on the day it is due, with no note beside the button", async () => {
    open();

    expect(await button()).toBeEnabled();
    expect(screen.queryByRole("button", { name: /^Check-In in/ })).not.toBeInTheDocument();
  });

  it("is on when it is late, and opens on the day it was due with a line saying so", async () => {
    open({}, due({ next_check_in_due: "2026-11-13" }));
    await userEvent.click(await button());
    const form = dialog();

    expect(await form.findByLabelText(new RegExp(`^${CheckInText.DATE}`))).toHaveValue("2026-11-13");
    expect(form.getByText("This check-in was due on 13 Nov.")).toBeInTheDocument();
  });

  it("opens on the first day that may still be written when it was due further back, and says the days are few", async () => {
    open({}, due({ next_check_in_due: "2026-11-03", started_on: "2026-11-02" }));
    await userEvent.click(await button());
    const form = dialog();

    expect(await form.findByLabelText(new RegExp(`^${CheckInText.DATE}`))).toHaveValue("2026-11-09");
    expect(form.getByText(CheckInText.LATE_LIMIT)).toBeInTheDocument();
  });

  it("opens on today when the check-in is due today, with no line about being late", async () => {
    open();
    await userEvent.click(await button());
    const form = dialog();

    expect(await form.findByLabelText(new RegExp(`^${CheckInText.DATE}`))).toHaveValue(TODAY);
    expect(form.queryByText(/^This check-in was due/)).not.toBeInTheDocument();
  });

  it("points at a day that already has a check-in, before it is sent", async () => {
    const fetch = open({ [mtssCheckInsPath(INTERVENTION_ID)]: [ok([checkIn({ date: "2026-11-13" })])] }, due({ next_check_in_due: "2026-11-13" }));
    await userEvent.click(await button());
    const form = dialog();

    expect(await form.findByText(CheckInText.ERROR_DATE_TAKEN)).toBeInTheDocument();
    await userEvent.click(form.getByRole("radio", { name: CheckInText.SKIPPED }));
    await userEvent.click(form.getByRole("radio", { name: "School holiday" }));
    expect(form.getByRole("button", { name: CheckInText.SAVE })).toBeDisabled();
    expect(posts(fetch, "POST")).toHaveLength(0);
  });

  it("is not offered when the person may not add check-ins, even when one is late", async () => {
    open({}, due({ next_check_in_due: "2026-11-10", can_check_in: false }));
    await screen.findByLabelText(InterventionDetailText.FACTS);

    expect(screen.queryByRole("button", { name: CheckInText.ADD })).not.toBeInTheDocument();
  });
});

describe("many check-ins and many changes", () => {
  const manyCheckIns = Array.from({ length: 12 }, (_, index) => checkIn({ id: `e1000000-0000-4000-8000-0000000001${String(index).padStart(2, "0")}`, date: `2026-11-${String(3 + index).padStart(2, "0")}`, value: 40 + index }));
  const changes = Array.from({ length: 12 }, (_, index) => ({ action: "INTERVENTION_EDITED" as never, at: `2026-11-${String(2 + index).padStart(2, "0")}T04:00:00.000Z`, by: { person_id: "p-owner", name: "Rina Wulan" }, reason: null }));
  const dueCheckIns = () => within(screen.getByRole("table", { name: InterventionDetailText.HISTORY_CAPTION }));
  const rowsOf = (table: ReturnType<typeof within>) => table.getAllByRole("row").slice(1).map((row: HTMLElement) => within(row).getAllByRole("cell")[0]!.textContent?.trim());

  it("pages the check-ins and opens on the last page, so the newest and the ones to come are in view", async () => {
    open({ [mtssCheckInsPath(INTERVENTION_ID)]: [ok(manyCheckIns)] }, due({ started_on: "2026-11-02", next_check_in_due: "2026-11-21" }));
    await screen.findByRole("table", { name: InterventionDetailText.HISTORY_CAPTION });

    expect(screen.getByText("11 to 15 of 15")).toBeInTheDocument();
    expect(rowsOf(dueCheckIns())).toHaveLength(5);

    await userEvent.click(screen.getAllByRole("button", { name: "Previous" })[0]!);

    expect(screen.getByText("1 to 10 of 15")).toBeInTheDocument();
    expect(rowsOf(dueCheckIns())).toHaveLength(10);
  });

  it("keeps the shown check-ins on one page when there are few, and says how many there are", async () => {
    open();
    await screen.findByRole("table", { name: InterventionDetailText.HISTORY_CAPTION });

    expect(screen.getByText("1 to 4 of 4")).toBeInTheDocument();
  });

  it("pages the history from its newest change", async () => {
    open({}, due({ history: changes }));
    const table = within(await screen.findByRole("table", { name: InterventionHistoryText.CAPTION }));

    expect(table.getAllByRole("row").slice(1)).toHaveLength(10);
    expect(screen.getByText("1 to 10 of 12")).toBeInTheDocument();
    await userEvent.click(screen.getAllByRole("button", { name: "Next" }).at(-1)!);
    expect(screen.getByText("11 to 12 of 12")).toBeInTheDocument();
  });
});

describe("who may add a check-in", () => {
  it("shows Add Check-In only when the server says the person may", async () => {
    open({}, intervention({ can_check_in: false }));
    await screen.findByLabelText(InterventionDetailText.FACTS);

    expect(addButton()).not.toBeInTheDocument();
  });

  it("shows the edit control only on a check-in the person may change", async () => {
    open({ [mtssCheckInsPath(INTERVENTION_ID)]: [ok([checkIn({ can_edit: false })])] });
    await screen.findByLabelText(InterventionDetailText.FACTS);

    expect(screen.queryByRole("button", { name: /Edit Check-In/ })).not.toBeInTheDocument();
  });

  it("sends someone who may not read MTSS back to the students and asks for nothing", () => {
    const fetch = mockApi({});
    session.user = validMe({ permissions: [Permission.USE] });
    render(DetailPage);

    expect(goto).toHaveBeenCalledWith(classRoute(CLASS), { replaceState: true });
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("adding a check-in", () => {
  const openForm = async () => {
    await userEvent.click(await screen.findByRole("button", { name: CheckInText.ADD }));
    return dialog();
  };

  it("asks what happened first, and then a number and a focus for a session that happened", async () => {
    open();
    const form = await openForm();
    expect(form.getByRole("button", { name: CheckInText.SAVE })).toBeDisabled();
    expect(form.queryByLabelText(/^Result/)).not.toBeInTheDocument();

    await userEvent.click(form.getByRole("radio", { name: CheckInText.DONE }));
    expect(form.getByLabelText(/^Result \(words per minute\)/)).toBeInTheDocument();
    expect(form.getByRole("button", { name: CheckInText.SAVE })).toBeDisabled();
    await userEvent.type(form.getByLabelText(/^Result \(words per minute\)/), "50");
    expect(form.getByRole("button", { name: CheckInText.SAVE })).toBeDisabled();
    await userEvent.click(form.getByRole("radio", { name: "Continue as planned" }));
    expect(form.getByRole("button", { name: CheckInText.SAVE })).toBeEnabled();
  });

  it("sends the check-in, saves it, reads the intervention again, and says so", async () => {
    const later = intervention({ progress: { baseline: 40, latest: 50, target: 60, unit: "words per minute", direction: "HIGHER_IS_BETTER" as never } });
    const fetch = open({
      [mtssCheckInsPath(INTERVENTION_ID)]: [ok([checkIn()]), { status: 201, body: { data: checkIn({ id: SECOND_CHECK_IN_ID, date: TODAY, value: 50 }) } }, ok([checkIn(), checkIn({ id: SECOND_CHECK_IN_ID, date: TODAY, value: 50 })])],
      [mtssInterventionPath(INTERVENTION_ID)]: [ok(due()), ok(later)],
    });
    const form = await openForm();
    await userEvent.click(form.getByRole("radio", { name: CheckInText.DONE }));
    await userEvent.type(form.getByLabelText(/^Result \(words per minute\)/), "50");
    await userEvent.click(form.getByRole("radio", { name: "Continue as planned" }));
    await userEvent.type(form.getByLabelText(CheckInText.NOTE), "Good day");

    await userEvent.click(form.getByRole("button", { name: CheckInText.SAVE }));

    await vi.waitFor(() => expect(posts(fetch, "POST")).toHaveLength(1));
    expect(JSON.parse(String(posts(fetch, "POST")[0]![1]!.body))).toEqual({ date: TODAY, performed: true, skip_reason: null, value: 50, signal: null, note: "Good day", weekly_focus: "CONTINUE" });
    await vi.waitFor(() => expect(toast.items.map((item) => item.message)).toContain(CheckInText.STORED));
    expect(await screen.findByRole("img", { name: /latest 50 words per minute/ })).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("asks a reason, and no number or focus, for a session that was skipped", async () => {
    const fetch = open({ [mtssCheckInsPath(INTERVENTION_ID)]: [ok([checkIn()]), { status: 201, body: { data: checkIn({ id: SECOND_CHECK_IN_ID }) } }, ok([checkIn()])] });
    const form = await openForm();

    await userEvent.click(form.getByRole("radio", { name: CheckInText.SKIPPED }));
    expect(form.queryByLabelText(/^Result \(/)).not.toBeInTheDocument();
    expect(form.queryByRole("group", { name: CheckInText.FOCUS })).not.toBeInTheDocument();
    expect(form.getByRole("button", { name: CheckInText.SAVE })).toBeDisabled();
    await userEvent.click(form.getByRole("radio", { name: "School holiday" }));
    await userEvent.click(form.getByRole("button", { name: CheckInText.SAVE }));

    await vi.waitFor(() => expect(posts(fetch, "POST")).toHaveLength(1));
    expect(JSON.parse(String(posts(fetch, "POST")[0]![1]!.body))).toEqual({ date: TODAY, performed: false, skip_reason: "SCHOOL_HOLIDAY", value: null, signal: null, note: null, weekly_focus: null });
  });

  it("asks a level instead of a number for an observation goal", async () => {
    open({}, level());
    const form = await openForm();

    await userEvent.click(form.getByRole("radio", { name: CheckInText.DONE }));

    expect(form.queryByLabelText(/^Result \(/)).not.toBeInTheDocument();
    expect(form.getByRole("group", { name: CheckInText.LEVEL })).toBeInTheDocument();
  });

  it("forgets what belonged to the other answer when what happened is changed", async () => {
    const fetch = open({ [mtssCheckInsPath(INTERVENTION_ID)]: [ok([checkIn()]), { status: 201, body: { data: checkIn({ id: SECOND_CHECK_IN_ID }) } }, ok([checkIn()])] });
    const form = await openForm();
    await userEvent.click(form.getByRole("radio", { name: CheckInText.DONE }));
    await userEvent.type(form.getByLabelText(/^Result \(/), "50");
    await userEvent.click(form.getByRole("radio", { name: "Continue as planned" }));

    await userEvent.click(form.getByRole("radio", { name: CheckInText.SKIPPED }));
    await userEvent.click(form.getByRole("radio", { name: "Student absent" }));
    await userEvent.click(form.getByRole("button", { name: CheckInText.SAVE }));

    await vi.waitFor(() => expect(posts(fetch, "POST")).toHaveLength(1));
    expect(JSON.parse(String(posts(fetch, "POST")[0]![1]!.body))).toMatchObject({ performed: false, value: null, weekly_focus: null });
  });

  it("starts again when what happened is changed back, with no number or focus left from before", async () => {
    open();
    const form = await openForm();
    await userEvent.click(form.getByRole("radio", { name: CheckInText.DONE }));
    await userEvent.type(form.getByLabelText(/^Result \(/), "50");
    await userEvent.click(form.getByRole("radio", { name: "Continue as planned" }));

    await userEvent.click(form.getByRole("radio", { name: CheckInText.SKIPPED }));
    await userEvent.click(form.getByRole("radio", { name: CheckInText.DONE }));

    expect(form.getByLabelText(/^Result \(/)).toHaveValue(null);
    expect(form.getByRole("radio", { name: "Continue as planned" })).not.toBeChecked();
  });

  it("keeps the day inside the range of the form", async () => {
    open();
    const form = await openForm();

    const date = form.getByLabelText(new RegExp(`^${CheckInText.DATE}`));
    expect(date).toHaveAttribute("min", "2026-11-09");
    expect(date).toHaveAttribute("max", TODAY);
  });

  it("shows the reason of the server and keeps the form open when the day already has a check-in", async () => {
    open({ [mtssCheckInsPath(INTERVENTION_ID)]: [ok([checkIn()]), { status: 409, body: { errors: "This day already has a check-in" } }] });
    const form = await openForm();
    await userEvent.click(form.getByRole("radio", { name: CheckInText.SKIPPED }));
    await userEvent.click(form.getByRole("radio", { name: "School holiday" }));

    await userEvent.click(form.getByRole("button", { name: CheckInText.SAVE }));

    expect(await form.findByRole("alert")).toHaveTextContent("This day already has a check-in");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
});

describe("changing a check-in", () => {
  it("opens it as it was written, without the day, and sends the version with the change", async () => {
    const fetch = open({ [mtssCheckInPath(CHECK_IN_ID)]: [ok(checkIn({ value: 48, version: 2 }))], [mtssCheckInsPath(INTERVENTION_ID)]: [ok([checkIn()])] });
    await userEvent.click(await screen.findByRole("button", { name: "Edit Check-In 9 Nov" }));
    const form = dialog();

    expect(form.queryByLabelText(new RegExp(`^${CheckInText.DATE}`))).not.toBeInTheDocument();
    expect(form.getByLabelText(/^Result \(/)).toHaveValue(45);
    await userEvent.clear(form.getByLabelText(/^Result \(/));
    await userEvent.type(form.getByLabelText(/^Result \(/), "48");
    await userEvent.click(form.getByRole("button", { name: CheckInText.SAVE }));

    await vi.waitFor(() => expect(posts(fetch, "PUT")).toHaveLength(1));
    expect(urls(fetch)).toContain(mtssCheckInPath(CHECK_IN_ID));
    expect(JSON.parse(String(posts(fetch, "PUT")[0]![1]!.body))).toEqual({ performed: true, skip_reason: null, value: 48, signal: null, note: "Read two pages without help.", weekly_focus: "CONTINUE", expected_version: 1 });
  });
});

describe("when the intervention cannot be read", () => {
  it("says it was not found, and offers a retry when the server fails", async () => {
    open({ [mtssInterventionPath(INTERVENTION_ID)]: [{ status: 404, body: {} }] });
    expect(await screen.findByText("Class not found")).toBeInTheDocument();
  });

  it("offers a retry when the server fails", async () => {
    open({ [mtssInterventionPath(INTERVENTION_ID)]: [{ status: 500, body: {} }] });

    expect(await screen.findByText(InterventionDetailText.FAILED_TITLE)).toBeInTheDocument();
  });
});

describe("pausing, resuming, ending and the owner", () => {
  const MANAGER = [...READER, Permission.MTSS_WRITE, Permission.MTSS_MANAGE];
  const menu = async () => userEvent.click(await screen.findByRole("button", { name: InterventionActionText.MORE }));
  const item = (name: string) => screen.getByRole("menuitem", { name });
  const call = (fetch: ReturnType<typeof vi.fn>, method: string) => posts(fetch, method).map(([url, init]) => ({ url: String(url), body: JSON.parse(String(init!.body)) }));
  const person = { person_id: "p-new", name: "Dewi Sari", email: "dewi@dev.local" };

  it("offers the menu only when there is something to do, and pause for a running intervention", async () => {
    open();
    await menu();

    expect(screen.getByRole("menuitem", { name: InterventionActionText.PAUSE })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: InterventionActionText.END })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: InterventionActionText.RESUME })).not.toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: InterventionActionText.OWNER })).not.toBeInTheDocument();
  });

  it("has no menu for someone who may not change the intervention, or for one that has ended", async () => {
    open({}, intervention({ can_edit: false, can_end: false }));
    await screen.findByLabelText(InterventionDetailText.FACTS);
    expect(screen.queryByRole("button", { name: InterventionActionText.MORE })).not.toBeInTheDocument();
  });

  it("offers a new owner to a manager", async () => {
    open({}, intervention(), MANAGER);
    await menu();

    expect(screen.getByRole("menuitem", { name: InterventionActionText.OWNER })).toBeInTheDocument();
  });

  it("asks a reason to pause, and sends it with the version", async () => {
    const fetch = open({ [mtssInterventionActionPath(INTERVENTION_ID, MtssInterventionAction.PAUSE)]: [ok(intervention({ status: MtssInterventionStatus.PAUSED }))] });
    await menu();
    await userEvent.click(item(InterventionActionText.PAUSE));
    const form = dialog();
    expect(form.getByRole("button", { name: InterventionActionText.PAUSE_SAVE })).toBeDisabled();

    await userEvent.click(form.getByRole("radio", { name: "School break" }));
    await userEvent.click(form.getByRole("button", { name: InterventionActionText.PAUSE_SAVE }));

    await vi.waitFor(() => expect(call(fetch, "PUT")).toHaveLength(1));
    expect(call(fetch, "PUT")[0]).toEqual({ url: expect.stringContaining("/pause"), body: { reason: "SCHOOL_BREAK", expected_version: 1 } });
    await vi.waitFor(() => expect(toast.items.map((entry) => entry.message)).toContain(InterventionActionText.PAUSED));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("resumes a paused intervention without asking anything, and shows why it was paused", async () => {
    const paused = intervention({ status: MtssInterventionStatus.PAUSED, pause_reason: "WAITING_FOR_TEAM" as never, version: 3 });
    const fetch = open({ [mtssInterventionActionPath(INTERVENTION_ID, MtssInterventionAction.RESUME)]: [ok(intervention())], [mtssInterventionPath(INTERVENTION_ID)]: [ok(paused), ok(intervention())] });
    expect(await screen.findByText("Waiting for the team")).toBeInTheDocument();
    await menu();

    await userEvent.click(item(InterventionActionText.RESUME));

    await vi.waitFor(() => expect(call(fetch, "PUT")).toHaveLength(1));
    expect(call(fetch, "PUT")[0]!.body).toEqual({ expected_version: 3 });
    await vi.waitFor(() => expect(screen.queryByText("Waiting for the team")).not.toBeInTheDocument());
  });

  it("asks an outcome and a next step to end, and shows both after", async () => {
    const ended = intervention({ status: MtssInterventionStatus.COMPLETED, outcome: "PARTIAL_PROGRESS" as never, next_step: "FADE" as never, completed_at: "2026-11-16T03:00:00.000Z", can_edit: false, can_end: false, can_check_in: false });
    const fetch = open({ [mtssInterventionActionPath(INTERVENTION_ID, MtssInterventionAction.END)]: [{ status: 200, body: { data: ended } }], [mtssInterventionPath(INTERVENTION_ID)]: [ok(intervention()), ok(ended)] });
    await menu();
    await userEvent.click(item(InterventionActionText.END));
    const form = dialog();
    expect(form.getByRole("button", { name: InterventionActionText.END_SAVE })).toBeDisabled();

    await userEvent.click(form.getByRole("radio", { name: "Partial progress" }));
    expect(form.getByRole("button", { name: InterventionActionText.END_SAVE })).toBeDisabled();
    await userEvent.click(form.getByRole("radio", { name: "Fade the support" }));
    await userEvent.click(form.getByRole("button", { name: InterventionActionText.END_SAVE }));

    await vi.waitFor(() => expect(call(fetch, "POST")).toHaveLength(1));
    expect(call(fetch, "POST")[0]!.body).toEqual({ outcome: "PARTIAL_PROGRESS", next_step: "FADE", expected_version: 1 });
    expect(await screen.findByText("Fade the support")).toBeInTheDocument();
    expect(screen.getByText("Partial progress")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: InterventionActionText.MORE })).not.toBeInTheDocument();
  });

  it("shows the reason of the server and keeps the dialog when the goal cannot be called met yet", async () => {
    open({ [mtssInterventionActionPath(INTERVENTION_ID, MtssInterventionAction.END)]: [{ status: 409, body: { errors: "Goal met needs 3 check-ins that happened" } }] });
    await menu();
    await userEvent.click(item(InterventionActionText.END));
    const form = dialog();
    await userEvent.click(form.getByRole("radio", { name: "Goal met" }));
    await userEvent.click(form.getByRole("radio", { name: "Close" }));

    await userEvent.click(form.getByRole("button", { name: InterventionActionText.END_SAVE }));

    expect(await form.findByRole("alert")).toHaveTextContent("Goal met needs 3 check-ins that happened");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("searches the teachers who may own it, and sends the one chosen, not the one who owns it now", async () => {
    const fetch = open(
      {
        [mtssPeoplePath({ role: "LEAD", page: "1", size: "10" })]: [ok({ items: [{ person_id: "p-owner", name: "Rina Wulan", email: "rina@dev.local" }, person], paging: { page: 1, size: 10, total: 2, total_pages: 1 } })],
        [mtssInterventionActionPath(INTERVENTION_ID, MtssInterventionAction.OWNER)]: [ok(intervention({ owner: { person_id: "p-new", name: "Dewi Sari" } }))],
      },
      intervention(),
      MANAGER,
    );
    await menu();
    await userEvent.click(item(InterventionActionText.OWNER));
    const form = dialog();

    await userEvent.click(await form.findByRole("radio", { name: "Rina Wulan" }));
    expect(form.getByRole("button", { name: InterventionActionText.OWNER_SAVE })).toBeDisabled();
    await userEvent.click(form.getByRole("radio", { name: "Dewi Sari" }));
    await userEvent.click(form.getByRole("button", { name: InterventionActionText.OWNER_SAVE }));

    await vi.waitFor(() => expect(call(fetch, "PUT")).toHaveLength(1));
    expect(call(fetch, "PUT")[0]!.body).toEqual({ owner_person_id: "p-new", expected_version: 1 });
  });
});

describe("changing the intervention", () => {
  const choices = {
    [mtssGoalTemplatePath(GOAL_ID)]: [ok(goal())],
    [mtssStrategiesPath({ focus_area_id: AREA_ID, tier: "TIER_2", include_universal: "true", size: "100" })]: [ok({ items: [strategy(), strategy({ id: SECOND_STRATEGY_ID, name: "Pair Reading" })], paging: { page: 1, size: 100, total: 2, total_pages: 1 } })],
  };
  const openEdit = async (routes: Parameters<typeof mockApi>[0] = {}, made = intervention()) => {
    const fetch = open({ ...choices, ...routes }, made);
    await userEvent.click(await screen.findByRole("button", { name: InterventionActionText.MORE }));
    await userEvent.click(screen.getByRole("menuitem", { name: InterventionActionText.EDIT }));
    return { fetch, form: dialog() };
  };

  it("offers Edit Intervention only to someone who may change it", async () => {
    open({}, intervention({ can_edit: false, can_end: false }));
    await screen.findByLabelText(InterventionDetailText.FACTS);

    expect(screen.queryByRole("button", { name: InterventionActionText.MORE })).not.toBeInTheDocument();
  });

  it("opens as the intervention is, with the criteria of the goal, the frequencies of the tier and the strategies that fit, and Save off", async () => {
    const { form } = await openEdit();

    expect(await form.findByLabelText(/^Target \(words per minute\)/)).toHaveValue(60);
    expect(form.getByRole("radio", { name: "Target reached three times in a row" })).toBeChecked();
    expect(form.getAllByRole("radio").map((radio) => radio.closest("label")?.textContent?.trim())).toEqual(["Target reached once", "Target reached three times in a row", "Once a week", "Twice a week"]);
    expect(form.getByRole("checkbox", { name: "Read Aloud" })).toBeChecked();
    expect(form.getByRole("checkbox", { name: "Pair Reading" })).not.toBeChecked();
    expect(form.getByRole("button", { name: InterventionActionText.EDIT_SAVE })).toBeDisabled();
  });

  it("sends what changed with the version, and reads the intervention again", async () => {
    const changed = intervention({ target_value: 65, version: 2 });
    const { fetch, form } = await openEdit({ [mtssInterventionPath(INTERVENTION_ID)]: [ok(intervention()), ok(changed), ok(changed)] });
    const target = await form.findByLabelText(/^Target \(/);
    await userEvent.clear(target);
    await userEvent.type(target, "65");
    await userEvent.click(form.getByRole("radio", { name: "Twice a week" }));
    await userEvent.click(form.getByRole("checkbox", { name: "Pair Reading" }));
    expect(form.getByRole("button", { name: InterventionActionText.EDIT_SAVE })).toBeEnabled();

    await userEvent.click(form.getByRole("button", { name: InterventionActionText.EDIT_SAVE }));

    await vi.waitFor(() => expect(posts(fetch, "PUT")).toHaveLength(1));
    expect(JSON.parse(String(posts(fetch, "PUT")[0]![1]!.body))).toEqual({ target_value: 65, criterion: "TARGET_THREE_IN_ROW", frequency: "TWICE_WEEKLY", strategy_ids: [STRATEGY_ID, SECOND_STRATEGY_ID], expected_version: 1 });
    await vi.waitFor(() => expect(toast.items.map((entry) => entry.message)).toContain(InterventionActionText.EDIT_SAVED));
    expect(await screen.findByText("65 words per minute")).toBeInTheDocument();
  });

  it("refuses a target that is not better than the baseline, as soon as it is typed", async () => {
    const { form } = await openEdit();
    const target = await form.findByLabelText(/^Target \(/);

    await userEvent.clear(target);
    await userEvent.type(target, "30");

    expect(await form.findByText("The target has to be higher than the baseline.")).toBeInTheDocument();
    expect(form.getByRole("button", { name: InterventionActionText.EDIT_SAVE })).toBeDisabled();
  });

  it("does not ask for a target when there is no baseline to compare it with", async () => {
    const { form } = await openEdit({ [mtssInterventionPath(INTERVENTION_ID)]: [ok(intervention({ baseline: { value: null, signal: null }, target_value: null })), ok(intervention())] }, intervention({ baseline: { value: null, signal: null }, target_value: null }));
    await form.findByRole("checkbox", { name: "Read Aloud" });
    expect(form.queryByLabelText(/^Target \(/)).not.toBeInTheDocument();
  });

  it("shows the reason of the server and keeps the dialog when someone else changed it first", async () => {
    const { form } = await openEdit({ [mtssInterventionPath(INTERVENTION_ID)]: [ok(intervention()), { status: 409, body: { errors: "Someone else changed this intervention" } }] });
    await userEvent.click(await form.findByRole("radio", { name: "Twice a week" }));

    await userEvent.click(form.getByRole("button", { name: InterventionActionText.EDIT_SAVE }));

    expect(await form.findByRole("alert")).toHaveTextContent("Someone else changed this intervention");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
});
