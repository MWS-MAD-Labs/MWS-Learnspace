import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { iepEvidenceDiscardPath, iepEvidencePath, iepEvidenceReopenPath, iepEvidenceSubmitPath, iepEvidenceWeekPath, iepEvidenceWeeksPath, iepStudentReportsPath, iepStudentReportsWritePath } from "#lib/constants/api.ts";
import { ButtonLabel, IepEvidenceFormText, IepGoalListText, IepEvidenceText, IepFormText, IepPeriodText } from "#lib/constants/copy.ts";
import { IepEvidenceState, IepReportStatus } from "#lib/constants/iep.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { iepReportRoute, Route } from "#lib/constants/routes.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";
import { ENTRY_ID, LAST_WEEK, SECOND_GOAL_ID, THIS_WEEK, evidenceEntry, evidenceGoal, evidenceWeek, evidenceWeeks } from "./iep-evidence-fixtures.ts";
import { GOAL_ID, IEP_STUDENT_ID } from "./iep-fixtures.ts";
import { REPORT_ID, report, reportItem, reportList } from "./iep-report-fixtures.ts";

const { goto } = vi.hoisted(() => ({ goto: vi.fn() }));
vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto, afterNavigate: () => undefined }));
vi.mock("$app/state", () => ({ page: { params: { id: "5d2c0000-0000-4000-8000-000000000001" }, url: new URL("http://app.test/iep") } }));

const { default: EvidencePageRoute } = await import("../routes/(app)/iep/students/[id]/evidence/+page.svelte");
const { default: Harness } = await import("./harness/IepStudentContextHarness.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");

const READER = [Permission.USE, Permission.IEP_READ];
const WRITER = [Permission.USE, Permission.IEP_READ, Permission.IEP_WRITE];
const MANAGER = [Permission.USE, Permission.IEP_READ, Permission.IEP_MANAGE];

const WEEK = iepEvidenceWeekPath(IEP_STUDENT_ID, THIS_WEEK);
const WEEKS = iepEvidenceWeeksPath(IEP_STUDENT_ID, { size: String(LIMITS.IEP_WEEKS_SIZE_MAX) });
const WRITE = iepEvidencePath(IEP_STUDENT_ID);
const SUBMIT = iepEvidenceSubmitPath(IEP_STUDENT_ID);
const REOPEN = iepEvidenceReopenPath(IEP_STUDENT_ID);

const as = (permissions: string[]) => {
  session.user = validMe({ permissions });
};
const calls = (fetch: ReturnType<typeof vi.fn>, method: string) => fetch.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === method);
const sent = (fetch: ReturnType<typeof vi.fn>, method: string, index = 0) => JSON.parse(String((calls(fetch, method)[index]![1] as RequestInit).body));
const type = (label: string | RegExp, value: string) => fireEvent.input(screen.getByLabelText(label), { target: { value } });

async function open(week = evidenceWeek(), permissions: string[] = WRITER, extra: Record<string, ReturnType<typeof ok>[]> = {}) {
  const fetch = mockApi({ [WEEK]: [ok(week)], [WEEKS]: [ok(evidenceWeeks())], ...extra });
  as(permissions);
  render(Harness, { component: EvidencePageRoute });
  await screen.findByRole("button", { name: /^Week/ });
  return fetch;
}

const chooseGoal = () => userEvent.click(screen.getByRole("button", { name: IepEvidenceText.ADD_ENTRY }));

async function fillForm() {
  await userEvent.click(screen.getByRole("button", { name: /Score/ }));
  await userEvent.click(screen.getByRole("option", { name: "3" }));
  await type(IepEvidenceFormText.RESPONSE_LABEL, "Greeted two classmates");
  await type(IepEvidenceFormText.STRENGTHS_LABEL, "Warm and eager");
  await type(IepEvidenceFormText.SUPPORT_NEEDS_LABEL, "A reminder at the door");
  await type(IepEvidenceFormText.HOME_SCHOOL_LABEL, "Practise names at dinner");
}

async function fillGoal() {
  await chooseGoal();
  await fillForm();
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-05T03:00:00Z"));
});

afterEach(() => {
  session.user = null;
  toast.clear();
  goto.mockClear();
  vi.restoreAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("/iep/students/[id]/evidence", () => {
  it("opens on this week, with the goal and nothing to fill until it is chosen", async () => {
    await open();

    expect(screen.getByRole("button", { name: new RegExp(`${IepEvidenceText.WEEK_LABEL}.*Week 1, Nov`) })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Greets a classmate by name" })).toBeInTheDocument();
    expect(screen.getByText(IepEvidenceText.NO_ENTRY_YET)).toBeInTheDocument();
    expect(screen.queryByText(/Three greetings a day/)).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: IepEvidenceText.SHOW_DETAILS }));
    expect(screen.getByText(/Three greetings a day/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: IepEvidenceText.ADD_ENTRY })).toBeInTheDocument();
    expect(screen.queryByLabelText(IepEvidenceFormText.RESPONSE_LABEL)).toBeNull();
    expect(screen.getByText("Not Started")).toBeInTheDocument();
  });

  describe("the card of a goal", () => {
    it("is closed at first, opens and closes with the arrow, and keeps the card of each goal apart", async () => {
      await open(evidenceWeek({ goals: [evidenceGoal(), evidenceGoal({ id: SECOND_GOAL_ID, goal_text: "Shares a toy" })] }));
      const [first, second] = screen.getAllByRole("button", { name: IepEvidenceText.SHOW_DETAILS });

      expect(first).toHaveAttribute("aria-expanded", "false");
      await userEvent.click(first!);
      expect(screen.getByRole("button", { name: IepEvidenceText.HIDE_DETAILS })).toHaveAttribute("aria-expanded", "true");
      expect(screen.getAllByRole("button", { name: IepEvidenceText.SHOW_DETAILS })).toEqual([second]);
      await userEvent.click(screen.getByRole("button", { name: IepEvidenceText.HIDE_DETAILS }));
      expect(screen.getAllByRole("button", { name: IepEvidenceText.SHOW_DETAILS })).toHaveLength(2);
    });

    it("opens the form only with Add Evidence, and Remove Evidence closes it again", async () => {
      await open();

      expect(screen.queryByLabelText(IepEvidenceFormText.RESPONSE_LABEL)).toBeNull();
      await chooseGoal();
      expect(screen.getByLabelText(IepEvidenceFormText.RESPONSE_LABEL)).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: IepEvidenceText.ADD_ENTRY })).toBeNull();
      await userEvent.click(screen.getByRole("button", { name: IepEvidenceText.REMOVE_ENTRY }));
      expect(screen.queryByLabelText(IepEvidenceFormText.RESPONSE_LABEL)).toBeNull();
      expect(screen.getByRole("button", { name: IepEvidenceText.ADD_ENTRY })).toBeInTheDocument();
    });

    it("keeps what was typed when the card is closed and opened again", async () => {
      await open();
      await chooseGoal();
      await fireEvent.input(screen.getByLabelText(IepEvidenceFormText.RESPONSE_LABEL), { target: { value: "Greeted two" } });

      await userEvent.click(screen.getByRole("button", { name: IepEvidenceText.HIDE_DETAILS }));
      expect(screen.queryByLabelText(IepEvidenceFormText.RESPONSE_LABEL)).toBeNull();
      await userEvent.click(screen.getByRole("button", { name: IepEvidenceText.SHOW_DETAILS }));

      expect(screen.getByLabelText(IepEvidenceFormText.RESPONSE_LABEL)).toHaveValue("Greeted two");
    });

    it("goes back to reading once the week is saved, and shows the score in the header", async () => {
      const saved = evidenceWeek({ state: IepEvidenceState.DRAFT, version: 1, entries: [evidenceEntry({ score: 3 })] });
      await open(evidenceWeek(), WRITER, { [WRITE]: [ok(saved)] });
      await fillGoal();

      await userEvent.click(screen.getByRole("button", { name: IepEvidenceText.SAVE }));

      await vi.waitFor(() => expect(screen.getByRole("button", { name: IepEvidenceText.EDIT_ENTRY })).toBeInTheDocument());
      expect(screen.getByText(`${IepEvidenceText.SCORE} 3`)).toBeInTheDocument();
      expect(screen.queryByLabelText(IepEvidenceFormText.RESPONSE_LABEL)).toBeNull();
    });
  });

  describe("writing a week", () => {
    it("shows the form of a goal once it is chosen, starting from the goal's own strategy, with character counters", async () => {
      await open();

      await chooseGoal();

      expect(screen.getByLabelText(IepEvidenceFormText.STRATEGY_LABEL)).toHaveValue("Picture cards at the door");
      expect(screen.getByLabelText(IepEvidenceFormText.RESPONSE_LABEL)).toHaveAttribute("maxlength", String(LIMITS.IEP_EVIDENCE_OUTCOME_MAX));
      expect(screen.getByLabelText(IepEvidenceFormText.STRENGTHS_LABEL)).toHaveAttribute("maxlength", String(LIMITS.IEP_EVIDENCE_TEXT_MAX));
      expect(screen.getByLabelText(IepEvidenceFormText.ACTIVITY_LABEL)).toHaveAttribute("maxlength", String(LIMITS.IEP_EVIDENCE_CONTEXT_MAX));
      expect(screen.getByText(`0/${LIMITS.IEP_EVIDENCE_OUTCOME_MAX}`)).toBeInTheDocument();
    });

    it("closes the form of a goal with Remove Evidence, without asking when nothing was written", async () => {
      const ask = vi.spyOn(confirm, "ask").mockResolvedValue(true);
      await open();
      await chooseGoal();

      await userEvent.click(screen.getByRole("button", { name: IepEvidenceText.REMOVE_ENTRY }));

      expect(ask).not.toHaveBeenCalled();
      expect(screen.queryByLabelText(IepEvidenceFormText.RESPONSE_LABEL)).toBeNull();
      expect(screen.getByRole("button", { name: IepEvidenceText.ADD_ENTRY })).toBeInTheDocument();
    });

    it("asks before removing a form with text, keeps it when the answer is no, and drops it when yes", async () => {
      const ask = vi.spyOn(confirm, "ask").mockResolvedValueOnce(false).mockResolvedValueOnce(true);
      await open();
      await chooseGoal();
      await type(IepEvidenceFormText.RESPONSE_LABEL, "Half written");

      await userEvent.click(screen.getByRole("button", { name: IepEvidenceText.REMOVE_ENTRY }));
      expect(ask).toHaveBeenCalledWith(expect.objectContaining({ title: IepEvidenceText.DISCARD_ENTRY_TITLE }));
      expect(screen.getByLabelText(IepEvidenceFormText.RESPONSE_LABEL)).toHaveValue("Half written");

      await userEvent.click(screen.getByRole("button", { name: IepEvidenceText.REMOVE_ENTRY }));
      expect(screen.queryByLabelText(IepEvidenceFormText.RESPONSE_LABEL)).toBeNull();
      await chooseGoal();
      expect(screen.getByLabelText(IepEvidenceFormText.RESPONSE_LABEL)).toHaveValue("");
    });

    it("keeps Save Draft and Submit Week off until a goal is chosen and its form is complete", async () => {
      await open();
      expect(screen.getByRole("button", { name: IepEvidenceText.SAVE })).toBeDisabled();
      expect(screen.getByRole("button", { name: IepEvidenceText.SUBMIT })).toBeDisabled();

      await chooseGoal();
      expect(screen.getByRole("button", { name: IepEvidenceText.SUBMIT })).toBeDisabled();

      await fillForm();
      expect(screen.getByRole("button", { name: IepEvidenceText.SAVE })).toBeEnabled();
      expect(screen.getByRole("button", { name: IepEvidenceText.SUBMIT })).toBeEnabled();
    });

    it("says what is missing once something was typed", async () => {
      await open();
      await chooseGoal();

      await type(IepEvidenceFormText.RESPONSE_LABEL, "x");
      await type(IepEvidenceFormText.RESPONSE_LABEL, "");

      expect(await screen.findByText(IepEvidenceFormText.RESPONSE_REQUIRED)).toBeInTheDocument();
      expect(screen.getByText(IepEvidenceFormText.SCORE_REQUIRED)).toBeInTheDocument();
    });

    it("offers Mark Achieved only from a score of 4, and goes back to Keep Active when the score falls", async () => {
      await open();
      await fillGoal();
      const keep = screen.getByRole("radio", { name: IepEvidenceFormText.KEEP_ACTIVE });
      const achieved = screen.getByRole("radio", { name: IepEvidenceFormText.MARK_ACHIEVED });
      expect(keep).toBeChecked();
      expect(achieved).toBeDisabled();
      expect(screen.getByText(IepEvidenceFormText.STATUS_HINT)).toBeInTheDocument();

      await userEvent.click(screen.getByRole("button", { name: /Score/ }));
      await userEvent.click(screen.getByRole("option", { name: "5" }));
      expect(achieved).toBeEnabled();
      await userEvent.click(achieved);
      expect(achieved).toBeChecked();

      await userEvent.click(screen.getByRole("button", { name: /Score/ }));
      await userEvent.click(screen.getByRole("option", { name: "2" }));
      expect(achieved).toBeDisabled();
      expect(keep).toBeChecked();
    });

    it("saves the draft with the goal version it was read at, and shows the week as a draft", async () => {
      const saved = evidenceWeek({ state: IepEvidenceState.DRAFT, version: 1, entries: [evidenceEntry()] });
      const fetch = await open(evidenceWeek({ goals: [evidenceGoal({ lifecycle_version: 4 })] }), WRITER, { [WRITE]: [ok(saved)] });
      await fillGoal();

      await userEvent.click(screen.getByRole("button", { name: IepEvidenceText.SAVE }));

      await vi.waitFor(() => expect(calls(fetch, "PUT")).toHaveLength(1));
      expect(sent(fetch, "PUT")).toEqual({
        week_starting: THIS_WEEK,
        expected_version: 0,
        entries: [
          {
            goal_id: GOAL_ID,
            expected_goal_lifecycle_version: 4,
            score: 3,
            achievement_confirmed: false,
            strategy_support: "Picture cards at the door",
            response_outcome: "Greeted two classmates",
            strengths: "Warm and eager",
            support_needs: "A reminder at the door",
            home_school_connection: "Practise names at dinner",
            activity: null,
            setting: null,
            frequency: null,
          },
        ],
      });
      expect(await screen.findByText("Draft")).toBeInTheDocument();
      expect(toast.items.map((item) => item.message)).toContain(IepEvidenceText.SAVED);
    });

    it("shows a saved draft already filled in", async () => {
      await open(evidenceWeek({ state: IepEvidenceState.DRAFT, version: 1, entries: [evidenceEntry({ response_outcome: "Greeted two classmates" })] }));

      expect(screen.queryByRole("button", { name: IepEvidenceText.ADD_ENTRY })).toBeNull();
      expect(screen.queryByLabelText(IepEvidenceFormText.RESPONSE_LABEL)).toBeNull();
      await userEvent.click(screen.getByRole("button", { name: IepEvidenceText.EDIT_ENTRY }));
      expect(screen.getByLabelText(IepEvidenceFormText.RESPONSE_LABEL)).toHaveValue("Greeted two classmates");
    });
  });

  describe("saving", () => {
    it("keeps Save Draft off for a draft that was not changed, and on again once it is", async () => {
      await open(evidenceWeek({ state: IepEvidenceState.DRAFT, version: 1, entries: [evidenceEntry({ response_outcome: "Greeted two classmates" })] }));

      expect(screen.getByRole("button", { name: IepEvidenceText.SAVE })).toBeDisabled();
      expect(screen.getByRole("button", { name: IepEvidenceText.SUBMIT })).toBeEnabled();

      await userEvent.click(screen.getByRole("button", { name: IepEvidenceText.EDIT_ENTRY }));
      await fireEvent.input(screen.getByLabelText(IepEvidenceFormText.RESPONSE_LABEL), { target: { value: "Greeted three classmates" } });
      expect(screen.getByRole("button", { name: IepEvidenceText.SAVE })).toBeEnabled();

      await fireEvent.input(screen.getByLabelText(IepEvidenceFormText.RESPONSE_LABEL), { target: { value: "Greeted two classmates" } });
      expect(screen.getByRole("button", { name: IepEvidenceText.SAVE })).toBeDisabled();
    });
  });

  describe("discarding a draft", () => {
    it("asks first, sends the version of the draft, and shows the week empty again", async () => {
      const draft = evidenceWeek({ state: IepEvidenceState.DRAFT, version: 2, entries: [evidenceEntry()] });
      const ask = vi.spyOn(confirm, "ask").mockResolvedValueOnce(false).mockResolvedValueOnce(true);
      const fetch = await open(draft, WRITER, { [iepEvidenceDiscardPath(IEP_STUDENT_ID, THIS_WEEK, 2)]: [ok(evidenceWeek())] });

      await userEvent.click(screen.getByRole("button", { name: IepGoalListText.DISCARD }));
      await vi.waitFor(() => expect(ask).toHaveBeenCalledTimes(1));
      expect(calls(fetch, "DELETE")).toHaveLength(0);

      await userEvent.click(screen.getByRole("button", { name: IepGoalListText.DISCARD }));
      await vi.waitFor(() => expect(calls(fetch, "DELETE")).toHaveLength(1));
      expect(toast.items.map((item) => item.message)).toContain(IepGoalListText.DISCARDED);
    });

    it("offers no discard for a week that was submitted, or to a reader", async () => {
      await open(evidenceWeek({ state: IepEvidenceState.SUBMITTED, version: 2, can_write: false, entries: [evidenceEntry()] }));
      expect(screen.queryByRole("button", { name: IepGoalListText.DISCARD })).toBeNull();
    });
  });

  describe("submitting", () => {
    it("asks first, saves what is typed, then submits with the version of the draft", async () => {
      const draft = evidenceWeek({ state: IepEvidenceState.DRAFT, version: 1, entries: [evidenceEntry()] });
      const done = evidenceWeek({ state: IepEvidenceState.SUBMITTED, version: 2, can_write: false, submitted_at: "2026-11-05T03:00:00.000Z", entries: [evidenceEntry()] });
      const ask = vi.spyOn(confirm, "ask").mockResolvedValue(true);
      const fetch = await open(evidenceWeek(), WRITER, { [WRITE]: [ok(draft)], [SUBMIT]: [ok(done)] });
      await fillGoal();

      await userEvent.click(screen.getByRole("button", { name: IepEvidenceText.SUBMIT }));

      await vi.waitFor(() => expect(calls(fetch, "POST")).toHaveLength(1));
      expect(ask).toHaveBeenCalledWith(expect.objectContaining({ title: IepEvidenceFormText.SUBMIT_TITLE }));
      expect(sent(fetch, "PUT").expected_version).toBe(0);
      expect(sent(fetch, "POST").expected_version).toBe(1);
      expect(await screen.findByText("Submitted")).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: IepEvidenceText.SUBMIT })).toBeNull();
      expect(screen.getByText(IepEvidenceText.LOCKED_NOTE)).toBeInTheDocument();
    });

    it("sends nothing when the answer is no", async () => {
      vi.spyOn(confirm, "ask").mockResolvedValue(false);
      const fetch = await open();
      await fillGoal();

      await userEvent.click(screen.getByRole("button", { name: IepEvidenceText.SUBMIT }));

      expect(calls(fetch, "PUT")).toHaveLength(0);
      expect(calls(fetch, "POST")).toHaveLength(0);
    });

    it("warns that an achievement becomes final when the week is submitted", async () => {
      const ask = vi.spyOn(confirm, "ask").mockResolvedValue(false);
      await open();
      await fillGoal();
      await userEvent.click(screen.getByRole("button", { name: /Score/ }));
      await userEvent.click(screen.getByRole("option", { name: "4" }));
      await userEvent.click(screen.getByRole("radio", { name: IepEvidenceFormText.MARK_ACHIEVED }));

      await userEvent.click(screen.getByRole("button", { name: IepEvidenceText.SUBMIT }));

      expect(ask).toHaveBeenCalledWith(expect.objectContaining({ message: expect.stringContaining(IepEvidenceFormText.ACHIEVED_WARNING) }));
    });

    it("reloads the week and says so when someone changed it first", async () => {
      vi.spyOn(confirm, "ask").mockResolvedValue(true);
      const fetch = await open(evidenceWeek(), WRITER, { [WRITE]: [{ status: 409, body: { errors: "The IEP was changed by someone else. Reload and try again." } }] });
      await fillGoal();

      await userEvent.click(screen.getByRole("button", { name: IepEvidenceText.SAVE }));

      await vi.waitFor(() => expect(toast.items.map((item) => item.message)).toContain(IepEvidenceText.STALE));
      expect(fetch.mock.calls.filter(([input]) => String(input).endsWith(WEEK)).length).toBeGreaterThan(1);
    });

    it("shows what the server refused as a message", async () => {
      await open(evidenceWeek(), WRITER, { [WRITE]: [{ status: 400, body: { errors: "A goal is not in effect during this week" } }] });
      await fillGoal();

      await userEvent.click(screen.getByRole("button", { name: IepEvidenceText.SAVE }));

      await vi.waitFor(() => expect(toast.items.map((item) => item.message)).toContain("A goal is not in effect during this week"));
    });
  });

  describe("who can do what", () => {
    it("shows a reader the week without any button or form", async () => {
      await open(evidenceWeek({ can_write: false, goals: [evidenceGoal({ can_write: false })] }), READER);

      for (const name of [IepEvidenceText.SAVE, IepEvidenceText.SUBMIT, IepEvidenceText.REOPEN]) expect(screen.queryByRole("button", { name })).toBeNull();
      expect(screen.queryByRole("button", { name: IepEvidenceText.ADD_ENTRY })).toBeNull();
      expect(screen.queryByText(IepEvidenceText.NOT_YOURS)).toBeNull();
    });

    it("shows the coordinator the week as it is, without telling them a goal is not theirs", async () => {
      await open(evidenceWeek({ can_write: false, can_manage: true, goals: [evidenceGoal({ can_write: false })] }), MANAGER);

      expect(screen.queryByText(IepEvidenceText.NOT_YOURS)).toBeNull();
      expect(screen.queryByRole("button", { name: IepEvidenceText.ADD_ENTRY })).toBeNull();
    });

    it("says why a goal cannot be written: not in effect this week", async () => {
      await open(evidenceWeek({ goals: [evidenceGoal({ in_effect: false })] }));

      expect(screen.getByText(IepEvidenceText.NOT_IN_EFFECT)).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: IepEvidenceText.ADD_ENTRY })).toBeNull();
    });

    it("lets a teacher write their goal and read the others", async () => {
      await open(
        evidenceWeek({
          goals: [evidenceGoal(), evidenceGoal({ id: SECOND_GOAL_ID, goal_text: "Shares a toy", can_write: false })],
          entries: [evidenceEntry({ id: "e7a10000-0000-4000-8000-000000000002", goal_id: SECOND_GOAL_ID, goal_text: "Shares a toy", score: 2, author: "budi@millennia21.id" })],
        }),
      );

      expect(screen.getAllByRole("button", { name: IepEvidenceText.ADD_ENTRY })).toHaveLength(1);
      await userEvent.click(screen.getAllByRole("button", { name: IepEvidenceText.SHOW_DETAILS })[1]!);
      expect(screen.getByText("budi@millennia21.id", { exact: false })).toBeInTheDocument();
    });
  });

  describe("a submitted week", () => {
    const submitted = (over = {}) =>
      evidenceWeek({ state: IepEvidenceState.SUBMITTED, version: 2, can_write: false, submitted_at: "2026-11-05T03:00:00.000Z", entries: [evidenceEntry({ score: 4, achievement_confirmed: true })], ...over });

    it("shows what was written, read only, with the score and the achievement", async () => {
      await open(submitted());

      expect(screen.queryByText("Greeted two classmates with a prompt")).toBeNull();
      await userEvent.click(screen.getByRole("button", { name: IepEvidenceText.SHOW_DETAILS }));
      expect(screen.getByText("Greeted two classmates with a prompt")).toBeInTheDocument();
      expect(screen.getByText(IepEvidenceText.ACHIEVED)).toBeInTheDocument();
      expect(screen.queryByRole("checkbox")).toBeNull();
      expect(screen.getByText(IepEvidenceText.LOCKED_NOTE)).toBeInTheDocument();
    });

    it("shows an entry of a goal that is no longer active, such as one achieved by this week", async () => {
      await open(submitted({ goals: [] }));

      expect(screen.getByRole("heading", { name: "Greets a classmate by name" })).toBeInTheDocument();
      expect(screen.queryByText(IepEvidenceText.NO_GOALS)).toBeNull();
    });

    it("lets a manager reopen it with a reason", async () => {
      const reopened = evidenceWeek({ state: IepEvidenceState.DRAFT, version: 3, entries: [evidenceEntry()], can_manage: true });
      const fetch = await open(submitted({ can_manage: true }), MANAGER, { [REOPEN]: [ok(reopened)] });

      await userEvent.click(screen.getByRole("button", { name: IepEvidenceText.REOPEN }));
      const dialog = screen.getByRole("dialog", { name: IepEvidenceFormText.REOPEN_TITLE });
      expect(within(dialog).getByRole("button", { name: IepEvidenceFormText.REOPEN_CONFIRM })).toBeDisabled();
      expect(within(dialog).queryByRole("checkbox")).toBeNull();
      expect(calls(fetch, "POST")).toHaveLength(0);

      await fireEvent.input(within(dialog).getByLabelText(IepEvidenceFormText.REASON_LABEL), { target: { value: "A score was wrong" } });
      await userEvent.click(within(dialog).getByRole("button", { name: IepEvidenceFormText.REOPEN_CONFIRM }));

      await vi.waitFor(() => expect(calls(fetch, "POST")).toHaveLength(1));
      expect(sent(fetch, "POST")).toEqual({ week_starting: THIS_WEEK, expected_version: 2, reason: "A score was wrong", confirmed: true });
      expect(await screen.findByRole("button", { name: IepEvidenceText.SAVE })).toBeInTheDocument();
      expect(toast.items.map((item) => item.message)).toContain(IepEvidenceText.REOPENED);
    });

    it("limits the reason and offers no reopen to a teacher", async () => {
      await open(submitted({ can_manage: true }), MANAGER);
      await userEvent.click(screen.getByRole("button", { name: IepEvidenceText.REOPEN }));
      expect(within(screen.getByRole("dialog")).getByLabelText(IepEvidenceFormText.REASON_LABEL)).toHaveAttribute("maxlength", String(LIMITS.IEP_REASON_MAX));
      await userEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: IepFormText.CLOSE }));
    });

    it("does not offer Reopen Week to someone who may not manage", async () => {
      await open(submitted(), WRITER);
      expect(screen.queryByRole("button", { name: IepEvidenceText.REOPEN })).toBeNull();
    });
  });

  describe("choosing another week", () => {
    const LAST = iepEvidenceWeekPath(IEP_STUDENT_ID, LAST_WEEK);

    it("says in the picker which weeks have no school", async () => {
      await open(evidenceWeek(), WRITER, { [WEEKS]: [ok(evidenceWeeks([], [LAST_WEEK]))] });

      await userEvent.click(screen.getByRole("button", { name: /^Week/ }));

      expect(screen.getByRole("option", { name: "Week 4, Oct (No school)" })).toBeInTheDocument();
      expect(screen.getAllByRole("option").filter((option) => option.textContent?.includes("No school"))).toHaveLength(1);
    });

    it("names the report block after the week that is open", async () => {
      const LAST = iepEvidenceWeekPath(IEP_STUDENT_ID, LAST_WEEK);
      await open(evidenceWeek(), WRITER, { [LAST]: [ok(evidenceWeek({ week_starting: LAST_WEEK, state: IepEvidenceState.SUBMITTED, version: 2, can_write: false, entries: [evidenceEntry()] }))], [iepStudentReportsPath(IEP_STUDENT_ID, { report_type: "WEEKLY", size: "100" })]: [ok(reportList([]))] });
      expect(await screen.findByRole("region", { name: "Report for Week 1, Nov" })).toBeInTheDocument();

      await userEvent.click(screen.getByRole("button", { name: /^Week/ }));
      await userEvent.click(screen.getByRole("option", { name: /^Week 4, Oct/ }));

      expect(await screen.findByRole("region", { name: "Report for Week 4, Oct" })).toBeInTheDocument();
    });

    it("loads that week", async () => {
      const fetch = await open(evidenceWeek(), WRITER, { [LAST]: [ok(evidenceWeek({ week_starting: LAST_WEEK, state: IepEvidenceState.DRAFT, version: 1, entries: [evidenceEntry()] }))] });

      await userEvent.click(screen.getByRole("button", { name: /^Week/ }));
      await userEvent.click(screen.getByRole("option", { name: new RegExp(`^Week 4, Oct`) }));

      await vi.waitFor(() => expect(fetch.mock.calls.some(([input]) => String(input).endsWith(LAST))).toBe(true));
      expect(await screen.findByText("Draft")).toBeInTheDocument();
    });

    it("asks before leaving a week with changes that are not saved, and stays when the answer is no", async () => {
      const ask = vi.spyOn(confirm, "ask").mockResolvedValue(false);
      const fetch = await open();
      await chooseGoal();
      await type(IepEvidenceFormText.RESPONSE_LABEL, "Half written");

      await userEvent.click(screen.getByRole("button", { name: /^Week/ }));
      await userEvent.click(screen.getByRole("option", { name: new RegExp(`^Week 4, Oct`) }));

      expect(ask).toHaveBeenCalledWith(expect.objectContaining({ title: IepEvidenceText.DISCARD_TITLE }));
      expect(fetch.mock.calls.some(([input]) => String(input).endsWith(iepEvidenceWeekPath(IEP_STUDENT_ID, LAST_WEEK)))).toBe(false);
      expect(screen.getByLabelText(IepEvidenceFormText.RESPONSE_LABEL)).toHaveValue("Half written");
    });

    it("does not ask when nothing was changed", async () => {
      const ask = vi.spyOn(confirm, "ask").mockResolvedValue(false);
      await open(evidenceWeek(), WRITER, { [LAST]: [ok(evidenceWeek({ week_starting: LAST_WEEK }))] });

      await userEvent.click(screen.getByRole("button", { name: /^Week/ }));
      await userEvent.click(screen.getByRole("option", { name: new RegExp(`^Week 4, Oct`) }));

      expect(ask).not.toHaveBeenCalled();
    });
  });

  it("says no goal is in effect when there is nothing to write or show", async () => {
    await open(evidenceWeek({ goals: [], can_write: false }));
    expect(screen.getByText(IepEvidenceText.NO_GOALS)).toBeInTheDocument();
  });

  it("tries again after a failure", async () => {
    mockApi({ [WEEK]: [{ status: 500, body: {} }, ok(evidenceWeek())], [WEEKS]: [ok(evidenceWeeks())] });
    as(WRITER);
    render(Harness, { component: EvidencePageRoute });

    await userEvent.click(await screen.findByRole("button", { name: ButtonLabel.TRY_AGAIN }));

    expect(await screen.findByRole("button", { name: /^Week/ })).toBeInTheDocument();
  });

  it("says the week cannot be opened for a student out of reach", async () => {
    mockApi({ [WEEK]: [{ status: 403, body: { errors: "x" } }], [WEEKS]: [ok(evidenceWeeks())] });
    as(READER);
    render(Harness, { component: EvidencePageRoute });

    expect(await screen.findByText(IepEvidenceText.FAILED_TITLE)).toBeInTheDocument();
  });

  it("sends someone with no part in the IEP home, and asks the server for nothing", async () => {
    const fetch = mockApi({});
    as([Permission.USE]);
    render(Harness, { component: EvidencePageRoute });

    await vi.waitFor(() => expect(goto).toHaveBeenCalledWith(Route.HOME, { replaceState: true }));
    expect(fetch).not.toHaveBeenCalled();
  });
});

void ENTRY_ID;

describe("the weekly report and the weeks without school", () => {
  const WEEKLY = iepStudentReportsPath(IEP_STUDENT_ID, { report_type: "WEEKLY", size: "100" });
  const WRITE_REPORT = iepStudentReportsWritePath(IEP_STUDENT_ID);
  const sentWeek = (over: Parameters<typeof evidenceWeek>[0] = {}) =>
    evidenceWeek({ state: IepEvidenceState.SUBMITTED, version: 2, can_write: false, submitted_at: "2026-11-05T03:00:00.000Z", entries: [evidenceEntry()], ...over });
  const reports = (...items: ReturnType<typeof reportItem>[]) => ok(reportList(items));

  it("says there is no school, names the holiday, and offers nothing to write", async () => {
    await open(evidenceWeek({ no_school: true, holiday_names: ["Mid Term Break", "Public Holiday"], can_write: false }), WRITER, { [WEEKLY]: [reports()] });

    expect(screen.getByText(IepPeriodText.NO_SCHOOL_TITLE)).toBeInTheDocument();
    expect(screen.getByText(`${IepPeriodText.NO_SCHOOL_MESSAGE} Mid Term Break, Public Holiday`)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: IepEvidenceText.ADD_ENTRY })).toBeNull();
    expect(screen.queryByRole("button", { name: IepEvidenceText.SUBMIT })).toBeNull();
    expect(screen.queryByText(IepPeriodText.WEEK_REPORT)).toBeNull();
  });

  it("offers to build the weekly report of a submitted week, and opens it", async () => {
    const fetch = await open(sentWeek(), WRITER, { [WEEKLY]: [reports()], [WRITE_REPORT]: [ok(report())] });

    await userEvent.click(await screen.findByRole("button", { name: IepPeriodText.GENERATE }));

    await vi.waitFor(() => expect(calls(fetch, "POST")).toHaveLength(1));
    expect(sent(fetch, "POST")).toEqual({ report_type: "WEEKLY", period_start: THIS_WEEK, expected_version: 0 });
    await vi.waitFor(() => expect(goto).toHaveBeenCalledWith(iepReportRoute(IEP_STUDENT_ID, REPORT_ID)));
  });

  it("says the week must be submitted first, and offers no button, while it is a draft", async () => {
    await open(evidenceWeek({ state: IepEvidenceState.DRAFT, version: 1, entries: [evidenceEntry()] }), WRITER, { [WEEKLY]: [reports()] });

    expect(await screen.findByText(IepPeriodText.WEEK_REPORT_HINT)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: IepPeriodText.GENERATE })).toBeNull();
  });

  it("shows the weekly report of the week with its state, and builds it again only when that can be", async () => {
    await open(sentWeek(), WRITER, { [WEEKLY]: [reports(reportItem({ period_start: THIS_WEEK, status: IepReportStatus.GENERATED }))] });

    expect(await screen.findByText("Generated")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: IepPeriodText.OPEN })).toHaveAttribute("href", iepReportRoute(IEP_STUDENT_ID, REPORT_ID));
    expect(screen.queryByRole("button", { name: IepPeriodText.GENERATE_AGAIN })).toBeNull();
    cleanup();

    await open(sentWeek(), WRITER, { [WEEKLY]: [reports(reportItem({ period_start: THIS_WEEK, status: IepReportStatus.GENERATED, is_stale: true }))] });
    expect(await screen.findByRole("button", { name: IepPeriodText.GENERATE_AGAIN })).toBeInTheDocument();
    cleanup();

    await open(sentWeek(), WRITER, { [WEEKLY]: [reports(reportItem({ period_start: THIS_WEEK, status: IepReportStatus.APPROVED }))] });
    expect(await screen.findByText("Approved")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: IepPeriodText.GENERATE_AGAIN })).toBeNull();
  });

  it("names the block as built from the evidence, and shows an old report beside an open week without buttons", async () => {
    const draft = evidenceWeek({ state: IepEvidenceState.DRAFT, version: 3, entries: [evidenceEntry()], can_manage: true });
    await open(draft, WRITER, { [WEEKLY]: [reports(reportItem({ period_start: THIS_WEEK, status: IepReportStatus.REVISION_REQUESTED, is_stale: true }))] });

    expect(await screen.findByRole("region", { name: "Report for Week 1, Nov" })).toBeInTheDocument();
    expect(screen.getByText(IepPeriodText.WEEK_REPORT_SOURCE)).toBeInTheDocument();
    expect(screen.getByText("Revision Requested")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: IepPeriodText.OPEN })).toHaveAttribute("href", iepReportRoute(IEP_STUDENT_ID, REPORT_ID));
    expect(screen.getByText(IepPeriodText.WEEK_REPORT_OPEN_AGAIN)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: IepPeriodText.GENERATE_AGAIN })).toBeNull();
    expect(screen.queryByRole("button", { name: IepGoalListText.DELETE_REPORT })).toBeNull();
  });

  it("offers no Delete Report for a generated report while the week is a draft", async () => {
    await open(evidenceWeek({ state: IepEvidenceState.DRAFT, version: 3, entries: [evidenceEntry()] }), WRITER, { [WEEKLY]: [reports(reportItem({ period_start: THIS_WEEK, status: IepReportStatus.GENERATED }))] });

    expect(await screen.findByText("Generated")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: IepGoalListText.DELETE_REPORT })).toBeNull();
  });

  it("offers Delete Report for a report that was only generated, once the week is submitted", async () => {
    await open(sentWeek(), WRITER, { [WEEKLY]: [reports(reportItem({ period_start: THIS_WEEK, status: IepReportStatus.GENERATED }))] });

    expect(await screen.findByRole("button", { name: IepGoalListText.DELETE_REPORT })).toBeInTheDocument();
    expect(screen.queryByText(IepPeriodText.WEEK_REPORT_OPEN_AGAIN)).toBeNull();
  });

  it("shows a reader the report of the week, or that there is none, without a button", async () => {
    await open(sentWeek(), READER, { [WEEKLY]: [reports()] });

    expect(await screen.findByText(IepPeriodText.WEEK_REPORT_NONE)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: IepPeriodText.GENERATE })).toBeNull();
  });
});
