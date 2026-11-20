import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mtssCheckInPath, mtssCheckInsPath, mtssInterventionPath } from "#lib/constants/api.ts";
import { CheckInText, InterventionDetailText } from "#lib/constants/copy.ts";
import { MtssSignal } from "#lib/constants/mtss.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { classRoute } from "#lib/constants/routes.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";
import { CHECK_IN_ID, INTERVENTION_ID, SECOND_CHECK_IN_ID, SECOND_STRATEGY_ID, STRATEGY_ID, checkIn, intervention, levelGoal } from "./intervention-fixtures.ts";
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
    ...over,
  });

const open = (routes: Parameters<typeof mockApi>[0] = {}, made = intervention(), permissions = READER) => {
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
  it("shows what it is, one value to each fact, and the strategies one under the other", async () => {
    open({}, intervention({ strategies: [{ id: STRATEGY_ID, name: "Read Aloud" }, { id: SECOND_STRATEGY_ID, name: "Pair Reading" }] }));

    const facts = within(await screen.findByLabelText(InterventionDetailText.FACTS));
    expect(facts.getByText("Indonesian")).toBeInTheDocument();
    expect(facts.getByText("Tier 2")).toBeInTheDocument();
    expect(facts.getByText("Active")).toBeInTheDocument();
    expect(facts.getByText("Rina Wulan")).toBeInTheDocument();
    expect(facts.getByText("40 words per minute")).toBeInTheDocument();
    expect(facts.getByText("60 words per minute")).toBeInTheDocument();
    expect(facts.getByText("Read Aloud")).toBeInTheDocument();
    expect(facts.getByText("Pair Reading")).toBeInTheDocument();
    expect(facts.getByText("Clear For MTSS")).toBeInTheDocument();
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
    expect(screen.getByText(InterventionDetailText.HISTORY_NONE)).toBeInTheDocument();
  });

  it("lists the check-ins with their date, result, value, reason, focus, note and author", async () => {
    open({ [mtssCheckInsPath(INTERVENTION_ID)]: [ok([checkIn(), checkIn({ id: SECOND_CHECK_IN_ID, date: "2026-11-12", performed: false, value: null, skip_reason: "STUDENT_ABSENT" as never, weekly_focus: null, note: null, can_edit: false })])] });

    const table = within(await screen.findByRole("table", { name: InterventionDetailText.HISTORY_CAPTION }));
    const rows = table.getAllByRole("row").slice(1);
    expect(rows).toHaveLength(2);
    expect(within(rows[0]!).getAllByRole("cell").map((cell) => cell.textContent?.trim())).toEqual(["9 Nov", "Done", "45 words per minute", "-", "Continue as planned", "Read two pages without help.", "Rina Wulan", ""]);
    expect(within(rows[1]!).getAllByRole("cell").map((cell) => cell.textContent?.trim()).slice(0, 5)).toEqual(["12 Nov", "Skipped", "-", "Student absent", "-"]);
    expect(within(rows[0]!).getByRole("button", { name: "Edit Check-In 9 Nov" })).toBeInTheDocument();
    expect(within(rows[1]!).queryByRole("button")).not.toBeInTheDocument();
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
      [mtssInterventionPath(INTERVENTION_ID)]: [ok(intervention()), ok(later)],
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
