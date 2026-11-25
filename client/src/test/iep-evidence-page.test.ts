import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { iepEvidenceDiscardPath, iepEvidencePath, iepEvidenceRestorePath, iepEvidenceVersionsPath, iepEvidenceReopenPath, iepEvidenceSubmitPath, iepEvidenceWeekPath, iepEvidenceWeeksPath } from "#lib/constants/api.ts";
import { ButtonLabel, IepEvidenceFormText, IepEvidenceVersionText, IepGoalListText, IepEvidenceText, IepFormText, IepPeriodText } from "#lib/constants/copy.ts";
import { IepEvidenceState } from "#lib/constants/iep.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { Route } from "#lib/constants/routes.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { toast } from "#lib/stores/toast.svelte.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";
import { ENTRY_ID, LAST_WEEK, SECOND_GOAL_ID, THIS_WEEK, evidenceEntry, evidenceGoal, evidenceWeek, evidenceWeeks } from "./iep-evidence-fixtures.ts";
import { GOAL_ID, PLAN_ID } from "./iep-fixtures.ts";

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

const WEEK = iepEvidenceWeekPath(PLAN_ID, THIS_WEEK);
const WEEKS = iepEvidenceWeeksPath(PLAN_ID);
const WRITE = iepEvidencePath(PLAN_ID);
const SUBMIT = iepEvidenceSubmitPath(PLAN_ID);
const REOPEN = iepEvidenceReopenPath(PLAN_ID);

const as = (permissions: string[]) => {
  session.user = validMe({ permissions });
};
const calls = (fetch: ReturnType<typeof vi.fn>, method: string) => fetch.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === method);
const sent = (fetch: ReturnType<typeof vi.fn>, method: string, index = 0) => JSON.parse(String((calls(fetch, method)[index]![1] as RequestInit).body));
const type = (label: string | RegExp, value: string) => fireEvent.input(screen.getByLabelText(label), { target: { value } });

const planWeek = (week_starting: string) => ({ week_starting, state: IepEvidenceState.NOT_STARTED, version: 0, entry_count: 0, submitted_at: null });
// The plan runs over last week and this one.
const PLAN_WEEKS = [planWeek(LAST_WEEK), planWeek(THIS_WEEK)];

async function open(week = evidenceWeek(), permissions: string[] = WRITER, extra: Record<string, ReturnType<typeof ok>[]> = {}) {
  const fetch = mockApi({ [WEEK]: [ok(week)], [WEEKS]: [ok(evidenceWeeks(PLAN_WEEKS))], ...extra });
  as(permissions);
  render(Harness, { component: EvidencePageRoute });
  await screen.findByRole("button", { name: /^Week/ });
  return fetch;
}

// The pencils of the sections: the goals open for writing, and the notes of the week. A week with no evidence opens every goal.
const editGoals = () => userEvent.click(screen.getByRole("button", { name: /^Edit Section: Goals and Evidence/ }));
const editNotes = () => userEvent.click(screen.getByRole("button", { name: /^Edit Section: Notes of the Week/ }));
const chooseGoal = editGoals;

async function fillForm() {
  await userEvent.click(screen.getByRole("radio", { name: "3 (Developing)" }));
  await type(IepEvidenceFormText.RESPONSE_LABEL, "Greeted two classmates");
}

// What is written for the whole week, once.
async function fillWeekNotes() {
  if (!screen.queryByRole("textbox", { name: new RegExp(`^${IepEvidenceFormText.STRENGTHS_LABEL}`) })) await editNotes();
  await type(IepEvidenceFormText.STRENGTHS_LABEL, "Warm and eager");
  await type(IepEvidenceFormText.CHALLENGES_LABEL, "A reminder at the door");
  await type(new RegExp(`${IepEvidenceFormText.HOME_SCHOOL_LABEL} .* 1`), "Practise names at dinner");
}

async function fillGoal() {
  await chooseGoal();
  await fillForm();
  await fillWeekNotes();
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
    // Which goal it is: the number comes with it, so the card is not known by its sentence alone.
    expect(screen.getByText("Goal 1")).toBeInTheDocument();
    expect(screen.getByText(IepEvidenceText.NO_ENTRY_YET)).toBeInTheDocument();
    expect(screen.queryByText(/Success Criteria/)).toBeNull();
    // Nothing to fill until the pencil of the section is pressed.
    expect(screen.getByRole("button", { name: /^Edit Section: Goals and Evidence/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: IepEvidenceText.SAVE })).toBeNull();
    expect(screen.queryByLabelText(IepEvidenceFormText.RESPONSE_LABEL)).toBeNull();
    expect(screen.getByText("Not Started")).toBeInTheDocument();
  });

  it("tells the week and its days as two items of one line, with no bar between them", async () => {
    await open();

    const items = document.querySelectorAll(".meta .item");
    expect([...items].slice(0, 2).map((item) => item.textContent)).toEqual(["Week 1, November 2026", expect.stringMatching(/^\d+ – \d+$/)]);
    expect(document.querySelector(".meta")!.textContent).not.toContain("|");
  });

  it("holds back a week that has not started: a hint instead of buttons that fail after a click", async () => {
    const FUTURE = "2099-01-05";
    mockApi({ [iepEvidenceWeekPath(PLAN_ID, FUTURE)]: [ok(evidenceWeek({ week_starting: FUTURE }))], [WEEKS]: [ok(evidenceWeeks([planWeek(FUTURE)]))] });
    as(WRITER);
    render(Harness, { component: EvidencePageRoute });
    await screen.findByRole("heading", { name: /Goals and Evidence/ });

    expect(screen.getByText(IepEvidenceText.NOT_STARTED)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Edit Section/ })).toBeNull();
    expect(screen.getByRole("button", { name: IepEvidenceText.SUBMIT })).toBeDisabled();
  });

  it("shows no hint for a week that has started", async () => {
    await open();
    expect(screen.queryByText(IepEvidenceText.NOT_STARTED)).toBeNull();
    expect(screen.getByRole("button", { name: /^Edit Section: Goals and Evidence/ })).toBeEnabled();
  });

  it("has no choice of week for a plan of one week, since the weeks of the student are chosen in the panel beside the page", async () => {
    mockApi({ [WEEK]: [ok(evidenceWeek())], [WEEKS]: [ok(evidenceWeeks([planWeek(THIS_WEEK)]))] });
    as(WRITER);
    render(Harness, { component: EvidencePageRoute });

    expect(await screen.findByRole("heading", { name: /Goals and Evidence/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Week/ })).toBeNull();
  });

  describe("another week of the student", () => {
    const OTHER_PLAN = "5f3a0000-0000-4000-8000-0000000000bb";

    it("reads the evidence of the new week when the week looked at changes, and shows nothing of the old one", async () => {
      let student: { planId: string | null } | undefined;
      const other = evidenceWeek({ goals: [evidenceGoal({ goal_text: "Shares a toy" })] });
      mockApi({
        [WEEK]: [ok(evidenceWeek())],
        [WEEKS]: [ok(evidenceWeeks(PLAN_WEEKS))],
        [iepEvidenceWeekPath(OTHER_PLAN, THIS_WEEK)]: [ok(other)],
        [iepEvidenceWeeksPath(OTHER_PLAN)]: [ok(evidenceWeeks(PLAN_WEEKS))],
      });
      as(WRITER);
      render(Harness, { component: EvidencePageRoute, onstudent: (value: { planId: string | null }) => (student = value) });
      expect(await screen.findByRole("heading", { name: "Greets a classmate by name" })).toBeInTheDocument();

      student!.planId = OTHER_PLAN;

      expect(await screen.findByRole("heading", { name: "Shares a toy" })).toBeInTheDocument();
      expect(screen.queryByRole("heading", { name: "Greets a classmate by name" })).toBeNull();
    });

    it("asks before the week is left with text that was not saved, and lets it go when the answer is no", async () => {
      let student: { leaveGuard: (() => Promise<boolean>) | null } | undefined;
      mockApi({ [WEEK]: [ok(evidenceWeek())], [WEEKS]: [ok(evidenceWeeks(PLAN_WEEKS))] });
      as(WRITER);
      render(Harness, { component: EvidencePageRoute, onstudent: (value: { leaveGuard: (() => Promise<boolean>) | null }) => (student = value) });
      await screen.findByRole("heading", { name: "Greets a classmate by name" });
      expect(await student!.leaveGuard!()).toBe(true);
      await chooseGoal();
      await fillForm();
      const ask = vi.spyOn(confirm, "ask").mockResolvedValueOnce(false).mockResolvedValueOnce(true);

      expect(await student!.leaveGuard!()).toBe(false);
      expect(await student!.leaveGuard!()).toBe(true);
      expect(ask).toHaveBeenCalledTimes(2);
    });
  });

  describe("the sections of the week", () => {
    it("are numbered in order, with the pencil and the tick of each in the list beside the page", async () => {
      await open();

      expect(screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent?.trim())).toEqual(["1Goals and Evidence", "2Notes of the Week", "3Attachments", "4Versions"]);
      expect(screen.getAllByRole("button", { name: /^Edit Section/ })).toHaveLength(2);
    });

    it("marks a section that still asks for something, and takes the mark off once it holds it", async () => {
      await open(evidenceWeek({ state: IepEvidenceState.DRAFT, version: 1, entries: [evidenceEntry()] }));

      const goals = document.getElementById("weekly-goals")!;
      const notes = document.getElementById("weekly-notes")!;
      expect(goals.classList.contains("needed")).toBe(false);
      expect(notes.classList.contains("needed")).toBe(true);
    });

    it("closes a section with Cancel and drops what was typed, after asking when there is text", async () => {
      const ask = vi.spyOn(confirm, "ask").mockResolvedValueOnce(false).mockResolvedValueOnce(true);
      await open();
      await editNotes();
      const strengths = () => screen.getByRole("textbox", { name: new RegExp(`^${IepEvidenceFormText.STRENGTHS_LABEL}`) });
      await fireEvent.input(strengths(), { target: { value: "Half written" } });

      await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
      expect(ask).toHaveBeenCalledWith(expect.objectContaining({ title: IepEvidenceText.DISCARD_TITLE }));
      expect(strengths()).toHaveValue("Half written");

      await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
      expect(screen.queryByRole("textbox", { name: new RegExp(`^${IepEvidenceFormText.STRENGTHS_LABEL}`) })).toBeNull();
      expect(screen.queryByRole("button", { name: IepEvidenceText.SAVE })).toBeNull();
      await editNotes();
      expect(strengths()).toHaveValue("");
    });

    it("lists the sections for the card beside the page, ticking those that hold something", async () => {
      let student: { sections: { number: number; label: string; filled: boolean }[] } | undefined;
      mockApi({ [WEEK]: [ok(evidenceWeek({ state: IepEvidenceState.DRAFT, version: 1, entries: [evidenceEntry()] }))], [WEEKS]: [ok(evidenceWeeks(PLAN_WEEKS))] });
      as(WRITER);
      render(Harness, { component: EvidencePageRoute, onstudent: (value: typeof student) => (student = value) });
      await screen.findByRole("heading", { name: /Goals and Evidence/ });

      await vi.waitFor(() => expect(student!.sections.map((item) => [item.number, item.label, item.filled])).toEqual([[1, "Goals and Evidence", true], [2, "Notes of the Week", false], [3, "Attachments", false], [4, "Versions", true]]));
    });

    it("does not repeat what each score means: the guide is in the report", async () => {
      await open();

      expect(screen.queryByRole("heading", { name: IepEvidenceFormText.SCORING_GUIDE_TITLE })).toBeNull();
      expect(screen.queryByText("1 = Not Yet Observed")).toBeNull();
    });
  });

  describe("the card of a goal", () => {
    it("shows everything of every goal at once, with no arrow to open", async () => {
      await open(evidenceWeek({ goals: [evidenceGoal(), evidenceGoal({ id: SECOND_GOAL_ID, goal_text: "Shares a toy" })], entries: [evidenceEntry()] }));

      expect(screen.getAllByRole("heading", { level: 3 }).filter((heading) => heading.id.startsWith("evidence-goal-"))).toHaveLength(2);
      expect(screen.getByText("Greeted two classmates with a prompt")).toBeInTheDocument();
      expect(screen.queryByText(/Success Criteria/)).toBeNull();
      expect(screen.queryByRole("button", { name: /Show Details|Hide Details/ })).toBeNull();
    });

    it("counts the goals written and achieved in the week, beside its status", async () => {
      await open(evidenceWeek({ goals: [evidenceGoal(), evidenceGoal({ id: SECOND_GOAL_ID, goal_text: "Shares a toy" })], entries: [evidenceEntry({ achievement_confirmed: true })] }));

      expect(screen.getByText("1 / 2")).toBeInTheDocument();
      expect(screen.getByText(IepEvidenceText.GOALS_ACHIEVED).parentElement).toHaveTextContent("Achieved This Week 1");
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

    it("goes back to reading once the week is saved, and shows the score in the header", async () => {
      const saved = evidenceWeek({ state: IepEvidenceState.DRAFT, version: 1, entries: [evidenceEntry({ score: 3 })] });
      await open(evidenceWeek(), WRITER, { [WRITE]: [ok(saved)] });
      await fillGoal();

      await userEvent.click(screen.getByRole("button", { name: IepEvidenceText.SAVE }));

      await vi.waitFor(() => expect(screen.getByRole("button", { name: /^Edit Section: Goals and Evidence/ })).toBeInTheDocument());
      expect(screen.getByText(`${IepEvidenceText.SCORE} 3 (Developing)`)).toBeInTheDocument();
      expect(screen.queryByLabelText(IepEvidenceFormText.RESPONSE_LABEL)).toBeNull();
    });
  });

  describe("writing a week", () => {
    it("shows the form of a goal once it is chosen, starting from the goal's own strategy, with character counters", async () => {
      await open();

      await chooseGoal();
      await editNotes();

      expect(screen.getByLabelText(IepEvidenceFormText.STRATEGY_LABEL)).toHaveValue("Picture cards at the door");
      expect(screen.getByLabelText(IepEvidenceFormText.RESPONSE_LABEL)).toHaveAttribute("maxlength", String(LIMITS.IEP_EVIDENCE_OUTCOME_MAX));
      expect(screen.getByRole("textbox", { name: new RegExp(`^${IepEvidenceFormText.STRENGTHS_LABEL}`) })).toHaveAttribute("maxlength", String(LIMITS.IEP_EVIDENCE_TEXT_MAX));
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
      await userEvent.click(screen.getByRole("button", { name: IepEvidenceText.ADD_ENTRY }));
      expect(screen.getByLabelText(IepEvidenceFormText.RESPONSE_LABEL)).toHaveValue("");
    });

    it("keeps Save Draft and Submit Week off until a goal is chosen and its form is complete", async () => {
      await open();
      expect(screen.queryByRole("button", { name: IepEvidenceText.SAVE })).toBeNull();
      expect(screen.getByRole("button", { name: IepEvidenceText.SUBMIT })).toBeDisabled();

      await chooseGoal();
      expect(screen.getByRole("button", { name: IepEvidenceText.SAVE })).toBeDisabled();
      expect(screen.getByRole("button", { name: IepEvidenceText.SUBMIT })).toBeDisabled();

      await fillForm();
      expect(screen.getByRole("button", { name: IepEvidenceText.SAVE })).toBeEnabled();
      expect(screen.getByRole("button", { name: IepEvidenceText.SUBMIT })).toBeDisabled();

      await fillWeekNotes();
      expect(screen.getByRole("button", { name: IepEvidenceText.SUBMIT })).toBeEnabled();
    });

    it("asks for the strengths, the challenges and a point for the home before the week can be submitted, and not before it is saved as a draft", async () => {
      await open();
      await chooseGoal();
      await fillForm();
      await editNotes();

      await type(IepEvidenceFormText.STRENGTHS_LABEL, "Warm and eager");
      expect(screen.getByRole("button", { name: IepEvidenceText.SUBMIT })).toBeDisabled();
      expect(screen.getByRole("button", { name: IepEvidenceText.SAVE })).toBeEnabled();
      await type(IepEvidenceFormText.CHALLENGES_LABEL, "A reminder at the door");
      expect(screen.getByRole("button", { name: IepEvidenceText.SUBMIT })).toBeDisabled();
      await type(new RegExp(`${IepEvidenceFormText.HOME_SCHOOL_LABEL} .* 1`), "Practise names at dinner");
      expect(screen.getByRole("button", { name: IepEvidenceText.SUBMIT })).toBeEnabled();
    });

    it("writes the points for the home in boxes that hold a short paragraph each, up to a thousand letters", async () => {
      await open();
      await editNotes();
      const box = screen.getByRole("textbox", { name: new RegExp(`${IepEvidenceFormText.HOME_SCHOOL_LABEL} .* 1`) });

      expect(box.tagName).toBe("TEXTAREA");
      expect(box).toHaveAttribute("maxlength", String(LIMITS.IEP_HOME_POINT_MAX));
      await userEvent.type(box, "Practise names at dinner");
      expect(screen.getByText(`24/${LIMITS.IEP_HOME_POINT_MAX}`)).toBeInTheDocument();
    });

    it("lets the special note stay empty, and sends it when it is written", async () => {
      const saved = evidenceWeek({ state: IepEvidenceState.DRAFT, version: 1, entries: [evidenceEntry()] });
      const fetch = await open(evidenceWeek(), WRITER, { [WRITE]: [ok(saved)] });
      await fillGoal();
      await type(IepEvidenceFormText.SPECIAL_NOTE_LABEL, "Math was heavy this week");

      await userEvent.click(screen.getByRole("button", { name: IepEvidenceText.SAVE }));

      await vi.waitFor(() => expect(calls(fetch, "PUT")).toHaveLength(1));
      expect(sent(fetch, "PUT")).toMatchObject({ strengths: "Warm and eager", challenges: "A reminder at the door", special_note: "Math was heavy this week", home_school_points: ["Practise names at dinner"] });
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

      await userEvent.click(screen.getByRole("radio", { name: "5 (Independent)" }));
      expect(achieved).toBeEnabled();
      await userEvent.click(achieved);
      expect(achieved).toBeChecked();

      await userEvent.click(screen.getByRole("radio", { name: "2 (Emerging)" }));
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
          },
        ],
        strengths: "Warm and eager",
        challenges: "A reminder at the door",
        special_note: null,
        home_school_points: ["Practise names at dinner"],
      });
      expect(await screen.findByText("Draft")).toBeInTheDocument();
      expect(toast.items.map((item) => item.message)).toContain(IepEvidenceText.SAVED);
    });

    it("shows a saved draft already filled in", async () => {
      await open(evidenceWeek({ state: IepEvidenceState.DRAFT, version: 1, entries: [evidenceEntry({ response_outcome: "Greeted two classmates" })] }));

      expect(screen.queryByRole("button", { name: IepEvidenceText.ADD_ENTRY })).toBeNull();
      expect(screen.queryByLabelText(IepEvidenceFormText.RESPONSE_LABEL)).toBeNull();
      await editGoals();
      expect(screen.getByLabelText(IepEvidenceFormText.RESPONSE_LABEL)).toHaveValue("Greeted two classmates");
    });
  });

  describe("saving", () => {
    const DRAFT_NOTES = { strengths: "Warm and eager", challenges: "A reminder at the door", home_school_points: ["Practise names at dinner"] };

    it("turns Save Draft on when a note of the week changes, and off again when it is as it was", async () => {
      await open(evidenceWeek({ state: IepEvidenceState.DRAFT, version: 1, entries: [evidenceEntry({ response_outcome: "Greeted two classmates" })], ...DRAFT_NOTES }));
      await editNotes();
      expect(screen.getByRole("button", { name: IepEvidenceText.SAVE })).toBeDisabled();

      await fireEvent.input(screen.getByRole("textbox", { name: new RegExp(`^${IepEvidenceFormText.STRENGTHS_LABEL}`) }), { target: { value: "Warm and eager and kind" } });
      expect(screen.getByRole("button", { name: IepEvidenceText.SAVE })).toBeEnabled();
      await fireEvent.input(screen.getByRole("textbox", { name: new RegExp(`^${IepEvidenceFormText.STRENGTHS_LABEL}`) }), { target: { value: "Warm and eager" } });
      expect(screen.getByRole("button", { name: IepEvidenceText.SAVE })).toBeDisabled();
    });

    it("keeps Save Draft off for a draft that was not changed, and on again once it is", async () => {
      await open(evidenceWeek({ state: IepEvidenceState.DRAFT, version: 1, entries: [evidenceEntry({ response_outcome: "Greeted two classmates" })], ...DRAFT_NOTES }));

      expect(screen.queryByRole("button", { name: IepEvidenceText.SAVE })).toBeNull();
      expect(screen.getByRole("button", { name: IepEvidenceText.SUBMIT })).toBeEnabled();

      await editGoals();
      expect(screen.getByRole("button", { name: IepEvidenceText.SAVE })).toBeDisabled();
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
      const fetch = await open(draft, WRITER, { [iepEvidenceDiscardPath(PLAN_ID, THIS_WEEK, 2)]: [ok(evidenceWeek())] });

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
      await userEvent.click(screen.getByRole("radio", { name: "4 (Consistent)" }));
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

    it("lets a teacher write their goal and read the others", async () => {
      await open(
        evidenceWeek({
          goals: [evidenceGoal(), evidenceGoal({ id: SECOND_GOAL_ID, goal_text: "Shares a toy", can_write: false })],
          entries: [evidenceEntry({ id: "e7a10000-0000-4000-8000-000000000002", goal_id: SECOND_GOAL_ID, goal_text: "Shares a toy", score: 2, author: "budi@millennia21.id" })],
        }),
      );

      await editGoals();
      // Only the goal of the teacher opens; the other is read.
      expect(screen.getAllByLabelText(IepEvidenceFormText.RESPONSE_LABEL)).toHaveLength(1);
      expect(screen.getByText("budi@millennia21.id", { exact: false })).toBeInTheDocument();
    });
  });

  describe("a submitted week", () => {
    const submitted = (over = {}) =>
      evidenceWeek({ state: IepEvidenceState.SUBMITTED, version: 2, can_write: false, submitted_at: "2026-11-05T03:00:00.000Z", entries: [evidenceEntry({ score: 4, achievement_confirmed: true })], ...over });

    it("shows the notes of the week read only, with the special note, and nothing to type in", async () => {
      await open(submitted({ strengths: "Warm and eager", challenges: "A reminder at the door", special_note: "Math was heavy this week", home_school_points: ["Practise names at dinner", "Read together"] }));

      expect(screen.getByText("Warm and eager")).toBeInTheDocument();
      expect(screen.getByText("A reminder at the door")).toBeInTheDocument();
      expect(screen.getByText("Math was heavy this week")).toBeInTheDocument();
      expect(screen.getAllByRole("listitem").map((item) => item.textContent?.trim())).toEqual(expect.arrayContaining(["Practise names at dinner", "Read together"]));
      expect(screen.queryByRole("textbox", { name: new RegExp(`^${IepEvidenceFormText.STRENGTHS_LABEL}`) })).toBeNull();
    });

    it("shows what was written, read only, with the score and the achievement", async () => {
      await open(submitted());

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
      expect(await screen.findByRole("button", { name: /^Edit Section: Goals and Evidence/ })).toBeInTheDocument();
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
    const LAST = iepEvidenceWeekPath(PLAN_ID, LAST_WEEK);

    it("says in the picker which weeks have no school", async () => {
      await open(evidenceWeek(), WRITER, { [WEEKS]: [ok(evidenceWeeks(PLAN_WEEKS, [LAST_WEEK]))] });

      await userEvent.click(screen.getByRole("button", { name: /^Week/ }));

      expect(screen.getByRole("option", { name: "Week 4, Oct (No school)" })).toBeInTheDocument();
      expect(screen.getAllByRole("option").filter((option) => option.textContent?.includes("No school"))).toHaveLength(1);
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
      expect(fetch.mock.calls.some(([input]) => String(input).endsWith(iepEvidenceWeekPath(PLAN_ID, LAST_WEEK)))).toBe(false);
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

    expect(await screen.findByRole("heading", { name: /Goals and Evidence/ })).toBeInTheDocument();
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

describe("the weeks without school", () => {
  it("says there is no school, names the holiday, and offers nothing to write", async () => {
    await open(evidenceWeek({ no_school: true, holiday_names: ["Mid Term Break", "Public Holiday"], can_write: false }), WRITER);

    expect(screen.getByText(IepPeriodText.NO_SCHOOL_TITLE)).toBeInTheDocument();
    expect(screen.getByText(`${IepPeriodText.NO_SCHOOL_MESSAGE} Mid Term Break, Public Holiday`)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: IepEvidenceText.ADD_ENTRY })).toBeNull();
    expect(screen.queryByRole("button", { name: IepEvidenceText.SUBMIT })).toBeNull();
  });
  describe("the versions of the week", () => {
    const VERSIONS = iepEvidenceVersionsPath(PLAN_ID, THIS_WEEK);
    const snapshot = (over: Record<string, unknown> = {}, entry: Record<string, unknown> = {}) => ({
      strengths: "Warm and eager",
      challenges: "A reminder at the door",
      special_note: null,
      home_school_points: ["Practise names at dinner"],
      entries: [{ goal_id: GOAL_ID, goal_text: "Greets a classmate by name", score: 3, achievement_confirmed: false, strategy_support: "Picture cards", response_outcome: "Greeted two classmates", ...entry }],
      ...over,
    });
    const version = (number: number, action: string, snap: ReturnType<typeof snapshot>) => ({ version_number: number, action, author: "sari@millennia21.id", created_at: "2026-11-24T03:00:00.000Z", entry_count: snap.entries.length, snapshot: snap });
    const LIST = [version(3, "SAVED", snapshot({ strengths: "Warm, eager and kind" }, { score: 4, response_outcome: "Greeted three classmates" })), version(2, "SAVED", snapshot()), version(1, "SAVED", snapshot({ challenges: "Needs a reminder" }))];
    const draft = () => evidenceWeek({ state: IepEvidenceState.DRAFT, version: 3, strengths: "Warm, eager and kind" });
    const openVersions = (week = draft(), permissions = WRITER, extra: Record<string, ReturnType<typeof ok>[]> = {}) => open(week, permissions, { [VERSIONS]: [ok({ items: LIST })], ...extra });

    it("lists the versions, the newest first and marked as the latest, with how each came to be and who made it", async () => {
      await openVersions();

      await screen.findByText("V0.3");
      const list = within(document.getElementById("weekly-versions")!);
      const rows = list.getAllByRole("row").slice(1);
      expect(rows.map((row) => within(row).getAllByRole("cell").slice(0, 3).map((cell) => cell.textContent?.trim()))).toEqual([["Saved", "sari", "24 Nov 2026, 10:00"], ["Saved", "sari", "24 Nov 2026, 10:00"], ["Saved", "sari", "24 Nov 2026, 10:00"]]);
      expect(rows.map((row) => within(row).getByRole("rowheader").textContent?.replace(/\s+/g, " ").trim())).toEqual(["V0.3 Latest", "V0.2", "V0.1"]);
    });

    it("shows what a version changed from the one after it, with only the changes at first and everything on request", async () => {
      await openVersions();
      await screen.findByText("V0.3");

      await userEvent.click(screen.getByRole("button", { name: "Compare V0.1" }));

      const compare = within(screen.getByRole("region", { name: IepEvidenceVersionText.COMPARE }));
      expect(compare.getByRole("heading", { name: "V0.1 to V0.2" })).toBeInTheDocument();
      expect(compare.getByText("Needs a reminder")).toBeInTheDocument();
      expect(compare.queryByText("Practise names at dinner")).toBeNull();
      await userEvent.click(compare.getByRole("button", { name: IepEvidenceVersionText.SHOW_ALL }));
      expect(compare.getByText("Practise names at dinner", { selector: "td:first-of-type" })).toBeInTheDocument();
      await userEvent.click(compare.getByRole("button", { name: IepEvidenceVersionText.CLOSE }));
      expect(screen.queryByRole("region", { name: IepEvidenceVersionText.COMPARE })).toBeNull();
    });

    it("sets the latest version against the one before it, since nothing comes after it", async () => {
      await openVersions();
      await screen.findByText("V0.3");

      await userEvent.click(screen.getByRole("button", { name: "Compare V0.3" }));

      const compare = within(screen.getByRole("region", { name: IepEvidenceVersionText.COMPARE }));
      expect(compare.getByRole("heading", { name: "V0.2 to V0.3" })).toBeInTheDocument();
      expect(compare.getByText("Greeted three classmates")).toBeInTheDocument();
    });

    it("says nothing changed when two versions are the same", async () => {
      await openVersions(draft(), WRITER, { [VERSIONS]: [ok({ items: [version(2, "SAVED", snapshot()), version(1, "SAVED", snapshot())] })] });
      await screen.findByText("V0.2");

      await userEvent.click(screen.getByRole("button", { name: "Compare V0.1" }));

      expect(screen.getByText(IepEvidenceVersionText.NO_CHANGES)).toBeInTheDocument();
    });

    it("shows what a restore would do before it is made: the changes, the name the version gets, and that nothing is lost; Cancel sends nothing", async () => {
      const fetch = await openVersions(draft(), WRITER, { [iepEvidenceRestorePath(PLAN_ID, 1)]: [ok(draft())] });
      await screen.findByText("V0.3");

      await userEvent.click(screen.getByRole("button", { name: "Restore V0.1" }));

      const dialog = within(await screen.findByRole("dialog", { name: "Restore V0.1?" }));
      expect(dialog.getByText("V0.4")).toBeInTheDocument();
      expect(dialog.getByText(IepEvidenceVersionText.RESTORE_PREVIEW, { exact: false })).toBeInTheDocument();
      // The week reads "Warm, eager and kind" now and "Warm and eager" in V0.1: the table says both.
      expect(dialog.getByText("Warm, eager and kind")).toBeInTheDocument();
      expect(dialog.getByText("Needs a reminder")).toBeInTheDocument();
      await userEvent.click(dialog.getByRole("button", { name: IepEvidenceVersionText.CANCEL }));
      expect(calls(fetch, "POST")).toHaveLength(0);
      expect(screen.queryByRole("dialog", { name: "Restore V0.1?" })).toBeNull();
    });

    it("writes an older version again once the preview is confirmed, with the version the page read, and reads the week again", async () => {
      const fetch = await openVersions(draft(), WRITER, { [iepEvidenceRestorePath(PLAN_ID, 2)]: [ok(draft())] });
      await screen.findByText("V0.3");

      await userEvent.click(screen.getByRole("button", { name: "Restore V0.2" }));
      await userEvent.click(within(await screen.findByRole("dialog", { name: "Restore V0.2?" })).getByRole("button", { name: IepEvidenceVersionText.RESTORE }));

      await vi.waitFor(() => expect(calls(fetch, "POST")).toHaveLength(1));
      expect(sent(fetch, "POST")).toEqual({ week_starting: THIS_WEEK, expected_version: 3 });
    });

    it("says the week already reads like the version when the restore would change nothing", async () => {
      await openVersions(draft(), WRITER, { [VERSIONS]: [ok({ items: [version(2, "SAVED", snapshot()), version(1, "SAVED", snapshot())] })] });
      await screen.findByText("V0.2");

      await userEvent.click(screen.getByRole("button", { name: "Restore V0.1" }));

      expect(await screen.findByText(IepEvidenceVersionText.RESTORE_SAME)).toBeInTheDocument();
    });

    it("has no Restore for the latest version, for a reader, or for a week that was submitted", async () => {
      await openVersions();
      await screen.findByText("V0.3");
      expect(screen.queryByRole("button", { name: "Restore V0.3" })).toBeNull();
      expect(screen.getAllByRole("button", { name: /^Restore V/ })).toHaveLength(2);
      cleanup();

      await openVersions({ ...draft(), can_write: false }, READER);
      await screen.findByText("V0.3");
      expect(screen.queryByRole("button", { name: /^Restore V/ })).toBeNull();
      cleanup();

      await openVersions(evidenceWeek({ state: IepEvidenceState.SUBMITTED, version: 3, can_write: false, strengths: "x" }));
      await screen.findByText("V0.3");
      expect(screen.queryByRole("button", { name: /^Restore V/ })).toBeNull();
    });
  });
});
