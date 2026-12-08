import { render, screen, waitFor } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { iepWeekNarrativePath } from "#lib/constants/api.ts";
import { fieldOfId, insertAt, monthNotesDone, narrativeFieldsOf, narrativeSavedRows, narrativeProblems, narrativeRequest, newNarrativeGroup, withNarrativeStudents, withRest } from "#lib/utils/iep-week-narrative.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { mockApi, ok } from "./academic-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
const { default: Narrative } = await import("#lib/components/iep/IepWeekNarrative.svelte");

const A = "7e000000-0000-4000-8000-000000000001";
const B = "7e000000-0000-4000-8000-000000000002";
const week = "2026-12-07";
const data = (groups: unknown[] = [], version = 0) => ({ week_starting: week, version, subjects: ["Math", "Science"], students: [{ id: A, full_name: "Alya Putri", locked: false }, { id: B, full_name: "Budi Santoso", locked: false }], groups });

describe("the groups of the week narrative", () => {
  it("always has the group of everyone not named, first, and a student is in one group", () => {
    const groups = withRest([newNarrativeGroup("one", false)]);
    expect(groups.map((group) => group.key)).toEqual(["rest", "one"]);
    const moved = withNarrativeStudents(withNarrativeStudents(groups, "one", [A, B]), "rest", [B]);
    expect(moved.find((group) => group.key === "one")!.student_ids).toEqual([A]);
  });

  it("puts a word where the cursor is, and knows the group and field of a text box", () => {
    expect(insertAt("Hello world", 6, 11, "{nick_name}")).toEqual({ text: "Hello {nick_name}", caret: 17 });
    expect(insertAt("ab", 1, 1, "X")).toEqual({ text: "aXb", caret: 2 });
    expect(fieldOfId("week-narrative-group-2-strengths")).toEqual({ key: "group-2", field: "strengths" });
    expect(fieldOfId("week-narrative-rest-note")).toEqual({ key: "rest", field: "special_note" });
    expect(fieldOfId("week-narrative-rest-home-1")).toEqual({ key: "rest", field: "home", index: 1 });
    expect(fieldOfId("other")).toBeNull();
  });

  it("asks for students in a named group, and sends cleaned texts", () => {
    expect(narrativeProblems([newNarrativeGroup("one", false)])).toEqual([]);
    expect(narrativeProblems([{ ...newNarrativeGroup("one", false), strengths: "calm" }])).toEqual(["A group needs students."]);
    expect(narrativeRequest([newNarrativeGroup("rest", true), newNarrativeGroup("one", false)]).map((group) => group.key)).toEqual(["rest"]);
    const group = { ...newNarrativeGroup("rest", true), student_ids: [A], strengths: " calm ", special_note: "  ", home_school_points: [" read ", ""] };
    expect(narrativeRequest([group])[0]).toMatchObject({ student_ids: [], strengths: "calm", special_note: null, home_school_points: ["read"] });
  });
});

describe("the outcome of the week", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("keeps Save Outcome off until something is written, then saves for the group", async () => {
    const fetchMock = mockApi({ [iepWeekNarrativePath(week)]: [ok(data())], [iepWeekNarrativePath()]: [ok(data([], 1))] });
    const onsaved = vi.fn();
    render(Narrative, { week, onsaved });

    const save = await screen.findByRole("button", { name: "Save Outcome" });
    expect(save).toBeDisabled();
    await userEvent.type(screen.getByLabelText("Response / Outcome"), "#N greeted a classmate");
    await waitFor(() => expect(save).toBeEnabled());
    await userEvent.click(save);

    expect(await screen.findByText("Outcome saved.")).toBeInTheDocument();
    expect(onsaved).toHaveBeenCalledTimes(1);
    const calls = fetchMock.mock.calls as unknown as [string, RequestInit][];
    const put = calls.find(([, init]) => init?.method === "PUT");
    expect(JSON.parse(String(put![1].body))).toMatchObject({ week_starting: week, expected_version: 0, groups: [{ is_rest: true, response_outcome: "#N greeted a classmate" }] });
  });

  it("says when no student has an approved plan", async () => {
    mockApi({ [iepWeekNarrativePath(week)]: [ok({ ...data(), students: [] })] });
    render(Narrative, { week });

    expect(await screen.findByText("No student has an approved plan this week.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add Group" })).toBeNull();
  });

  it("shows the group of everyone, or the named groups with at least one, by the toggle", async () => {
    mockApi({ [iepWeekNarrativePath(week)]: [ok(data())] });
    render(Narrative, { week });

    expect(await screen.findByRole("article", { name: "Everyone" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Add Group" })).toBeNull();
    await userEvent.click(screen.getByRole("radio", { name: "Per Group" }));
    expect(screen.getByRole("article", { name: "Group 1" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Remove Group" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Add Group" }));
    expect(screen.getByRole("article", { name: "Group 2" })).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Remove Group" })).toHaveLength(2);
  });

  it("has a button to add a home-school point in every group, and sends no empty point", async () => {
    const fetchMock = mockApi({ [iepWeekNarrativePath(week)]: [ok(data())], [iepWeekNarrativePath()]: [ok(data([], 1))] });
    render(Narrative, { week });

    expect(await screen.findByRole("button", { name: /^Add Point Home-School/ })).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Response / Outcome"), "x");
    await userEvent.click(screen.getByRole("button", { name: "Save Outcome" }));
    await screen.findByText("Outcome saved.");
    const put = (fetchMock.mock.calls as unknown as [string, RequestInit][]).find(([, init]) => init?.method === "PUT");
    expect(JSON.parse(String(put![1].body)).groups[0].home_school_points).toEqual([]);
  });

  it("offers the words about the student, closed until it is needed", async () => {
    mockApi({ [iepWeekNarrativePath(week)]: [ok(data())] });
    render(Narrative, { week });

    await userEvent.click(await screen.findByRole("button", { name: "Words About the Student" }));
    expect(screen.getByText("{student_name}")).toBeInTheDocument();
    expect(screen.getByText("{parents}")).toBeInTheDocument();
  });

  const saved = [{ key: "rest", is_rest: true, student_ids: [], response_outcome: "Greeted a classmate", strengths: "", challenges: "", special_note: null, home_school_points: ["Practice"] }];

  it("has no Edit Outcome with no student to write for, even when a saved group is left", async () => {
    mockApi({ [iepWeekNarrativePath(week)]: [ok({ ...data(saved, 1), students: [] })] });
    render(Narrative, { week });

    expect(await screen.findByText("No student has an approved plan this week.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit Outcome" })).toBeNull();
  });

  it("is only read once every student was sent: the saved table stays, with no Edit, no form and no Save", async () => {
    const sent = { ...data(saved, 1), students: data().students.map((student) => ({ ...student, locked: true })) };
    mockApi({ [iepWeekNarrativePath(week)]: [ok(sent)] });
    render(Narrative, { week });

    expect(await screen.findByText("Greeted a classmate")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Save Outcome" })).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("offers the words of the week before as an example, and copies nothing of them", async () => {
    const before = "2026-11-30";
    mockApi({ [iepWeekNarrativePath(week)]: [ok(data())], [iepWeekNarrativePath(before)]: [ok(data(saved, 1))] });
    render(Narrative, { week, previous: before });

    expect(await screen.findByLabelText("Response / Outcome")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Last Week" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Last Week: Response / Outcome" }));

    expect(await screen.findByText("Greeted a classmate")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Hide Last Week: Response / Outcome" }));
    expect(screen.queryByText("Greeted a classmate")).toBeNull();
    expect((screen.getByLabelText("Response / Outcome") as HTMLTextAreaElement).value).toBe("");
  });

  it("has no Last Week button without a week before", async () => {
    mockApi({ [iepWeekNarrativePath(week)]: [ok(data())] });
    render(Narrative, { week });

    expect(await screen.findByLabelText("Response / Outcome")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Last Week/ })).toBeNull();
  });

  it("is only read on the Plan tab, with an icon to open the page that writes it and no form", async () => {
    mockApi({ [iepWeekNarrativePath(week)]: [ok(data([], 1))] });
    render(Narrative, { week, href: "/iep/plan/outcome?month=2026-12" });

    expect(await screen.findByRole("button", { name: "Edit Outcome" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Response / Outcome")).toBeNull();
    expect(screen.queryByRole("button", { name: "Save Outcome" })).toBeNull();
  });

  it("reads what is saved as a table with a column for each group, with a dash for what is empty, and Edit opens the form and Cancel puts it back", async () => {
    mockApi({ [iepWeekNarrativePath(week)]: [ok(data(saved, 1))] });
    render(Narrative, { week });

    expect(await screen.findByRole("table")).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Everyone" })).toBeInTheDocument();
    expect(screen.getByText("Practice")).toBeInTheDocument();
    expect(screen.getByText("Greeted a classmate")).toBeInTheDocument();
    expect(screen.getAllByText("-").length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: "Save Outcome" })).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: "Edit Outcome" }));
    await userEvent.type(screen.getByLabelText("Response / Outcome"), " more");
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(await screen.findByRole("button", { name: "Edit Outcome" })).toBeInTheDocument();
    expect(screen.queryByText("Greeted a classmate more")).toBeNull();
  });

  it("puts a word of the card into the text box written in last", async () => {
    mockApi({ [iepWeekNarrativePath(week)]: [ok(data())] });
    render(Narrative, { week });

    await userEvent.type(await screen.findByLabelText("Strengths Observed This Week"), "Calm and ");
    await userEvent.click(screen.getByRole("button", { name: "Words About the Student" }));
    await userEvent.click(screen.getByRole("button", { name: "{nick_name}" }));

    expect(screen.getByLabelText("Strengths Observed This Week")).toHaveValue("Calm and {nick_name}");
  });

  it("puts a word in the home-school point that was written in last, and not in the response", async () => {
    mockApi({ [iepWeekNarrativePath(week)]: [ok(data([], 1))] });
    render(Narrative, { week });

    await userEvent.click(await screen.findByRole("button", { name: "Words About the Student" }));
    await userEvent.click(screen.getByLabelText(/Home-School Connection Point 1/));
    await userEvent.click(screen.getByRole("button", { name: "{nick_name}" }));

    expect(screen.getByLabelText(/Home-School Connection Point 1/)).toHaveValue("{nick_name}");
    expect(screen.getByLabelText("Response / Outcome")).toHaveValue("");
  });

  it("puts the teacher of a subject of the class in the words, and keeps Insert off until one is chosen", async () => {
    mockApi({ [iepWeekNarrativePath(week)]: [ok(data([], 1))] });
    render(Narrative, { week });

    await userEvent.click(await screen.findByRole("button", { name: "Words About the Student" }));
    await userEvent.click(screen.getByLabelText("Strengths Observed This Week"));
    const insert = screen.getByRole("button", { name: "Insert" });
    expect(insert).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: /Subject/ }));
    await userEvent.click(await screen.findByRole("option", { name: "Science" }));
    await userEvent.click(insert);

    expect(screen.getByLabelText("Strengths Observed This Week")).toHaveValue("{subject_teacher:Science}");
  });

  it("puts a word into the Response / Outcome, both when it was written in last and when nothing was written yet", async () => {
    mockApi({ [iepWeekNarrativePath(week)]: [ok(data())] });
    render(Narrative, { week });

    await userEvent.click(await screen.findByRole("button", { name: "Words About the Student" }));
    await userEvent.click(screen.getByRole("button", { name: "{student_name}" }));
    expect(screen.getByLabelText("Response / Outcome")).toHaveValue("{student_name}");

    await userEvent.type(screen.getByLabelText("Response / Outcome"), " greeted ");
    await userEvent.click(screen.getByRole("button", { name: "{nick_name}" }));
    expect(screen.getByLabelText("Response / Outcome")).toHaveValue("{student_name} greeted {nick_name}");
  });

  it("shows Reset only when something is written, and clears it after asking", async () => {
    mockApi({ [iepWeekNarrativePath(week)]: [ok(data())] });
    render(Narrative, { week });

    await screen.findByRole("article", { name: "Everyone" });
    expect(screen.queryByRole("button", { name: "Reset" })).toBeNull();
    await userEvent.type(screen.getByLabelText("Response / Outcome"), "calm");
    await userEvent.click(screen.getByRole("button", { name: "Reset" }));
    await waitFor(() => expect(confirm.request).not.toBeNull());
    confirm.answer(true);
    await waitFor(() => expect(screen.getByLabelText("Response / Outcome")).toHaveValue(""));
  });
});

describe("the notes of the month", () => {
  it("knows a box of the month by its id, and when both notes are written", () => {
    expect(fieldOfId("week-narrative-rest-observation")).toEqual({ key: "rest", field: "observation" });
    expect(fieldOfId("week-narrative-group-1-recommendations-2")).toEqual({ key: "group-1", field: "recommendations", index: 2 });

    const group = newNarrativeGroup("rest", true);
    expect(monthNotesDone([group])).toBe(false);
    expect(monthNotesDone([{ ...group, observation: "Steady", recommendations: ["Read"] }])).toBe(true);
    expect(monthNotesDone([{ ...group, observation: "Steady", recommendations: [""] }])).toBe(false);
  });

  it("adds their rows to what is read only where something was written", () => {
    const plain = { week_starting: "2026-07-20", version: 1, is_last_week: false, students: [], subjects: [], groups: [{ ...newNarrativeGroup("rest", true), strengths: "Calm" }] };
    expect(narrativeFieldsOf(narrativeSavedRows(plain)).map((field) => field.label)).not.toContain("Descriptive Observation");
    const month = { ...plain, groups: [{ ...plain.groups[0]!, observation: "Steady", recommendations: ["Read"] }] };
    expect(narrativeFieldsOf(narrativeSavedRows(month)).map((field) => field.label)).toEqual(expect.arrayContaining(["Descriptive Observation", "Recommendations for Parents"]));
  });
});
