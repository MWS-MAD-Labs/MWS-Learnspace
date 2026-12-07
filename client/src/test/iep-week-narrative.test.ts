import { render, screen, waitFor } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { iepWeekNarrativePath } from "#lib/constants/api.ts";
import { narrativeProblems, narrativeRequest, newNarrativeGroup, withNarrativeStudents, withRest } from "#lib/utils/iep-week-narrative.ts";
import { mockApi, ok } from "./academic-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
const { default: Narrative } = await import("#lib/components/iep/IepWeekNarrative.svelte");

const A = "7e000000-0000-4000-8000-000000000001";
const B = "7e000000-0000-4000-8000-000000000002";
const week = "2026-12-07";
const data = (groups: unknown[] = [], version = 0) => ({ week_starting: week, version, students: [{ id: A, full_name: "Alya Putri", locked: false }, { id: B, full_name: "Budi Santoso", locked: false }], groups });

describe("the groups of the week narrative", () => {
  it("always has the group of everyone not named, first, and a student is in one group", () => {
    const groups = withRest([newNarrativeGroup("one", false)]);
    expect(groups.map((group) => group.key)).toEqual(["rest", "one"]);
    const moved = withNarrativeStudents(withNarrativeStudents(groups, "one", [A, B]), "rest", [B]);
    expect(moved.find((group) => group.key === "one")!.student_ids).toEqual([A]);
  });

  it("asks for students in a named group, and sends cleaned texts", () => {
    expect(narrativeProblems([newNarrativeGroup("one", false)])).toEqual(["A group needs students."]);
    const group = { ...newNarrativeGroup("rest", true), student_ids: [A], strengths: " calm ", special_note: "  ", home_school_points: [" read ", ""] };
    expect(narrativeRequest([group])[0]).toMatchObject({ student_ids: [], strengths: "calm", special_note: null, home_school_points: ["read"] });
  });
});

describe("the outcome of the week", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("keeps Save Outcome off until something is written, then saves for the group", async () => {
    const fetchMock = mockApi({ [iepWeekNarrativePath(week)]: [ok(data())], [iepWeekNarrativePath()]: [ok(data([], 1))] });
    render(Narrative, { week });

    const save = await screen.findByRole("button", { name: "Save Outcome" });
    expect(save).toBeDisabled();
    await userEvent.type(screen.getByLabelText("Response / Outcome"), "#N greeted a classmate");
    await waitFor(() => expect(save).toBeEnabled());
    await userEvent.click(save);

    expect(await screen.findByText("Outcome saved.")).toBeInTheDocument();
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

  it("puts Add Group under the groups, and the group it adds is there to see", async () => {
    mockApi({ [iepWeekNarrativePath(week)]: [ok(data())] });
    render(Narrative, { week });

    await userEvent.click(await screen.findByRole("button", { name: "Add Group" }));

    expect(screen.getByRole("article", { name: "Group 1" })).toBeInTheDocument();
  });
});
