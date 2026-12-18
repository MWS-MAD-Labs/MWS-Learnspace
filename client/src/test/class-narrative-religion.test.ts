import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { NarrativeDoneProblem, NarrativeKind, NarrativeProblem, ObjectiveReligionTab, ObjectiveView } from "#lib/constants/class-narrative.ts";
import { ReportScale } from "#lib/constants/class-report.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { Religion, religionLabel } from "#lib/constants/religion.ts";
import { ObjectiveGridState } from "#lib/stores/class-narrative-grid.svelte.ts";
import { ClassNarrativeState } from "#lib/stores/class-narrative.svelte.ts";
import { placedCount } from "#lib/utils/class-narrative-grid.ts";
import { doneProblemsOf, religionTabs, requestOf, setEveryone, setObjectiveReligion, withoutLevel, type StudentRow, type SubjectDraft } from "#lib/utils/class-narrative.ts";
import type { ClassNarrative, NarrativeSubject } from "#lib/validation/class-narrative.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto: vi.fn(), afterNavigate: () => undefined }));

const { default: Sheet } = await import("#lib/components/class-narrative/NarrativeObjectiveSheet.svelte");
const { default: List } = await import("#lib/components/class-narrative/NarrativeObjectiveList.svelte");
const { default: Reader } = await import("#lib/components/class-narrative/NarrativeObjectiveReader.svelte");

const ANA = { id: "a", full_name: "Ana Lestari", religion: Religion.ISLAM, religion_other: null };
const BUDI = { id: "b", full_name: "Budi Santoso", religion: Religion.CATHOLICISM, religion_other: null };
const CITRA = { id: "c", full_name: "Citra Ayu", religion: Religion.ISLAM, religion_other: null };
const DEWI = { id: "d", full_name: "Dewi Lestari", religion: null, religion_other: null };
const STUDENTS = [ANA, BUDI, CITRA];
const draft = (): SubjectDraft => ({
  focus: "",
  groups: [],
  objectives: [
    { id: "o1", text: "Explains Surah Al-'Ashr", religion: Religion.ISLAM, levels: { a: 3 } },
    { id: "o2", text: "Prays the Our Father", religion: Religion.CATHOLICISM, levels: { b: 2 } },
  ],
});

const subject = (overrides: Partial<NarrativeSubject> = {}): NarrativeSubject =>
  ({
    subject_id: "s", subject_name: "Religion", homeroom_held: false, by_religion: true, scale: ReportScale.BEGINNER, level_names: null, writers: [{ person_id: "p", name: "Rina Hapsari" }],
    focus: "", objectives: draft().objectives.map(({ levels: _levels, ...row }) => row), objective_levels: { o1: { a: 3 }, o2: { b: 2 } },
    version: 1, done: false, can_reopen: false, has_writer: true, can_write: true, groups: [], revision_parts: [], revision_levels: [],
    ...overrides,
  }) as NarrativeSubject;

const narrativeState = (students: StudentRow[] = STUDENTS) => {
  const state = new ClassNarrativeState("class", "2026-12");
  state.narrative = { status: "DRAFT", version: 1, summary: null, sees_all: false, progress: null, can_decide: false, review: { phases: [], phase: null }, delivery: null, subjects: [subject()] } as unknown as ClassNarrative;
  state.students = students;
  state.drafts = { s: draft() };
  return state;
};

describe("the objectives of a subject written per religion", () => {
  it("names a tab for each religion of the class with how many objectives it has, Other by the name Central keeps", () => {
    const kejawen = { id: "k", full_name: "Kirana", religion: Religion.OTHER, religion_other: "Kejawen" };
    expect(religionTabs([...STUDENTS, kejawen], draft().objectives)).toEqual([
      { religion: Religion.ISLAM, label: "Islamic", students: 2, objectives: 1 },
      { religion: Religion.CATHOLICISM, label: "Catholic", students: 1, objectives: 1 },
      { religion: Religion.OTHER, label: "Kejawen", students: 1, objectives: 0 },
    ]);
    expect([religionLabel(Religion.PROTESTANTISM, null), religionLabel(Religion.OTHER, null)]).toEqual(["Christian", "Religion"]);
  });

  it("assesses only the students of the religion of an objective, and sends the religion with it", () => {
    expect(withoutLevel(draft().objectives[0]!, STUDENTS).map((row) => row.id)).toEqual(["c"]);
    expect(placedCount(draft(), STUDENTS)).toEqual({ placed: 2, total: 3 });
    expect(setEveryone(draft(), "o2", 1, STUDENTS).objectives[1]!.levels).toEqual({ b: 1 });
    expect(requestOf(draft(), 1).objectives.map((row) => row.religion)).toEqual([Religion.ISLAM, Religion.CATHOLICISM]);
  });

  it("is done once each religion has an objective and each student a level at those of their religion; a student without a religion holds it back", () => {
    const levelled = { ...draft(), objectives: draft().objectives.map((row) => (row.id === "o1" ? { ...row, levels: { a: 3, c: 1 } } : row)) };
    expect(doneProblemsOf(levelled, NarrativeKind.MONTHLY, STUDENTS, [], true)).toEqual([]);
    expect(doneProblemsOf(draft(), NarrativeKind.MONTHLY, STUDENTS, [], true)).toEqual([NarrativeDoneProblem.LEVELS_MISSING]);
    expect(doneProblemsOf({ ...levelled, objectives: levelled.objectives.slice(0, 1) }, NarrativeKind.MONTHLY, STUDENTS, [], true)).toEqual([NarrativeDoneProblem.RELIGION_NO_OBJECTIVES]);
    expect(doneProblemsOf(levelled, NarrativeKind.MONTHLY, [...STUDENTS, DEWI], [], true)).toEqual([NarrativeDoneProblem.RELIGION_MISSING]);
  });

  it("shows the grid one religion at a time, and an objective added goes to the religion shown, twelve at most for each", () => {
    const state = narrativeState();
    const grid = new ObjectiveGridState(state, "s");
    expect(grid.religion).toBe(Religion.ISLAM);
    expect([grid.objectives.map((row) => row.id), grid.students.map((row) => row.id)]).toEqual([["o1"], ["a", "c"]]);
    grid.setReligion(Religion.CATHOLICISM);
    expect([grid.objectives.map((row) => row.id), grid.students.map((row) => row.id)]).toEqual([["o2"], ["b"]]);
    grid.addObjective();
    expect(state.draft("s").objectives.at(-1)!.religion).toBe(Religion.CATHOLICISM);
    for (let at = 0; at < LIMITS.REPORT_OBJECTIVES_MAX + 2; at++) grid.addObjective();
    expect(grid.objectives).toHaveLength(LIMITS.REPORT_OBJECTIVES_MAX);
    expect(state.draft("s").objectives.filter((row) => row.religion === Religion.ISLAM)).toHaveLength(1);
  });

  it("has a tab for each religion and names the students without one behind a count", async () => {
    render(Sheet, { state: narrativeState([...STUDENTS, DEWI]), subject: subject() });
    const religions = screen.getByRole("tablist", { name: "Religions" });
    expect(within(religions).getAllByRole("tab").map((tab) => tab.textContent?.replace(/\s+/g, " ").trim())).toEqual(["Islamic 1", "Catholic 1"]);
    await userEvent.click(screen.getByRole("button", { name: "1 Religion not set in Central" }));
    expect(await screen.findByText("Dewi Lestari")).toBeInTheDocument();
  });

  it("shows no tab of religions for a class of one religion, nor for another subject", () => {
    const islamOnly = narrativeState([ANA, CITRA]);
    islamOnly.drafts = { s: { ...draft(), objectives: draft().objectives.slice(0, 1) } };
    const { unmount } = render(Sheet, { state: islamOnly, subject: subject() });
    expect(screen.queryByRole("tablist", { name: "Religions" })).toBeNull();
    unmount();
    const plain = narrativeState();
    plain.narrative = { ...plain.narrative!, subjects: [subject({ by_religion: false })] };
    plain.drafts = { s: { ...draft(), objectives: [{ id: "o1", text: "Count", levels: {} }] } };
    render(Sheet, { state: plain, subject: subject({ by_religion: false }) });
    expect(screen.queryByRole("tablist", { name: "Religions" })).toBeNull();
    expect(screen.queryByText(/Religion not set/)).toBeNull();
  });

  it("puts the objectives written before the subject was per religion in Not Set, where each is given a religion, and holds Save and Done until all have one", async () => {
    const state = narrativeState();
    state.drafts = { s: { ...draft(), objectives: [...draft().objectives, { id: "o3", text: "Tell a story of the faith", levels: { a: 2, b: 1, c: 3 } }] } };
    const grid = new ObjectiveGridState(state, "s");
    expect(grid.unset.map((row) => row.id)).toEqual(["o3"]);
    expect(state.problems("s")).toContain(NarrativeProblem.OBJECTIVE_RELIGION_MISSING);
    expect(doneProblemsOf(state.draft("s"), NarrativeKind.MONTHLY, STUDENTS, [], true)).toContain(NarrativeDoneProblem.OBJECTIVE_RELIGION_MISSING);
    grid.setTab(ObjectiveReligionTab.NOT_SET);
    expect([grid.notSet, grid.canAdd, grid.objectives.map((row) => row.id), grid.students]).toEqual([true, false, ["o3"], []]);
    grid.setTab("NOT_A_TAB");
    expect(grid.notSet).toBe(true);

    render(Sheet, { state, subject: subject() });
    expect(within(screen.getByRole("tablist", { name: "Religions" })).getByRole("tab", { name: /Not Set/ })).toBeInTheDocument();
    // Given Islam, it keeps the levels of the Muslim students only, and Not Set goes away.
    grid.setObjectiveReligion("o3", Religion.ISLAM);
    expect(state.draft("s").objectives[2]).toMatchObject({ religion: Religion.ISLAM, levels: { a: 2, c: 3 } });
    expect([grid.unset, grid.notSet, state.problems("s")]).toEqual([[], false, []]);
    expect(setObjectiveReligion(draft(), "o1", Religion.CATHOLICISM, STUDENTS).objectives[0]!.levels).toEqual({});
  });

  it("chooses the religion of an objective in Not Set from its row", async () => {
    const state = narrativeState();
    state.drafts = { s: { ...draft(), objectives: [{ id: "o3", text: "Tell a story of the faith", levels: {} }] } };
    const grid = new ObjectiveGridState(state, "s");
    grid.setView(ObjectiveView.OBJECTIVES);
    grid.setTab(ObjectiveReligionTab.NOT_SET);
    render(List, { grid, disabled: false });
    expect(screen.queryByRole("button", { name: /Add Objective/ })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: /Religion of O1/ }));
    await userEvent.click(await screen.findByRole("option", { name: "Hindu" }));
    expect(state.draft("s").objectives[0]!.religion).toBe(Religion.HINDUISM);
  });

  it("is read one religion after another under its name", () => {
    render(Reader, { subject: subject({ can_write: false }), students: STUDENTS });
    expect(screen.getAllByRole("heading", { level: 3 }).map((row) => row.textContent)).toEqual(["Islamic", "Catholic"]);
    expect(within(screen.getByRole("list", { name: "Catholic" })).getByText("Prays the Our Father")).toBeInTheDocument();
  });
});
