import { render, screen, waitFor } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { iepWeekScoresPath } from "#lib/constants/api.ts";
import { changedScores, draftOf, everyoneScore, offeredIn, studentsIn, withBucket, withEveryone } from "#lib/utils/iep-scoring.ts";
import type { IepScoreGroup } from "#lib/validation/iep.ts";
import { mockApi, ok } from "./academic-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
const { default: Scoring } = await import("#lib/components/iep/IepWeekScoring.svelte");

const G1 = "7c000000-0000-4000-8000-000000000001";
const G2 = "7c000000-0000-4000-8000-000000000002";
const G3 = "7c000000-0000-4000-8000-000000000003";
const S = (n: number) => `7d000000-0000-4000-8000-00000000000${n}`;
const GROUP: IepScoreGroup = {
  key: "k",
  goal_text: "Greets a classmate",
  strategy_support: "Picture cards",
  items: [
    { goal_id: G1, student: { id: S(1), full_name: "Alya Putri" }, score: 2, locked: false },
    { goal_id: G2, student: { id: S(2), full_name: "Budi Santoso" }, score: null, locked: false },
    { goal_id: G3, student: { id: S(3), full_name: "Citra Dewi" }, score: 5, locked: true },
  ],
};

describe("the boxes of the scores", () => {
  it("reads the scores written so far and offers the students whose score is not submitted", () => {
    const draft = draftOf([GROUP]);

    expect(draft).toEqual({ [G1]: 2, [G2]: null, [G3]: 5 });
    expect(studentsIn(GROUP, draft, 2)).toEqual([G1]);
    expect(offeredIn(GROUP).map((option) => option.label)).toEqual(["Alya Putri", "Budi Santoso"]);
  });

  it("moves a student into a box from the one they were in, and empties a box when they are taken out", () => {
    const moved = withBucket(GROUP, draftOf([GROUP]), 4, [G1, G2]);
    expect(moved).toEqual({ [G1]: 4, [G2]: 4, [G3]: 5 });
    expect(withBucket(GROUP, moved, 4, [G2])).toEqual({ [G1]: null, [G2]: 4, [G3]: 5 });
  });

  it("sends only the scores that are new or changed", () => {
    expect(changedScores([GROUP], draftOf([GROUP]))).toEqual([]);
    expect(changedScores([GROUP], withBucket(GROUP, draftOf([GROUP]), 3, [G1, G2]))).toEqual([{ goal_id: G1, score: 3 }, { goal_id: G2, score: 3 }]);
  });
});

describe("the scoring of a week", () => {
  afterEach(() => vi.unstubAllGlobals());
  const week = "2026-12-07";

  it("is only read on the Plan tab: the score of each student as text, an icon to open the page, and nothing to save", async () => {
    mockApi({ [iepWeekScoresPath(week)]: [ok({ week_starting: week, groups: [GROUP] })] });
    render(Scoring, { week, href: "/iep/plan/scores?month=2026-12" });

    expect(await screen.findByRole("button", { name: "Edit Scores" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Save Scores" })).toBeNull();
    expect(screen.queryByRole("radio", { name: "Per Group" })).toBeNull();
  });

  it("keeps Save Scores off until a score changes, then saves the changes", async () => {
    const fetchMock = mockApi({
      [iepWeekScoresPath(week)]: [ok({ week_starting: week, groups: [GROUP] }), ok({ week_starting: week, groups: [GROUP] })],
      [iepWeekScoresPath()]: [ok({ scored: 1 })],
    });
    render(Scoring, { week });

    const save = await screen.findByRole("button", { name: "Save Scores" });
    expect(save).toBeDisabled();
    await userEvent.click(screen.getByRole("radio", { name: "Per Group" }));
    await userEvent.click(screen.getByRole("button", { name: /Score Budi Santoso/ }));
    await userEvent.click(await screen.findByRole("option", { name: "4" }));
    await waitFor(() => expect(save).toBeEnabled());
    await userEvent.click(save);

    expect(await screen.findByText("Scores saved.")).toBeInTheDocument();
    const calls = fetchMock.mock.calls as unknown as [string, RequestInit][];
    const put = calls.find(([, init]) => init?.method === "PUT");
    expect(JSON.parse(String(put![1].body))).toEqual({ week_starting: week, scores: [{ goal_id: G2, score: 4 }] });
  });

  it("gives one score to everyone of a goal who can still be scored, and shows Mixed while they differ", async () => {
    const fetchMock = mockApi({
      [iepWeekScoresPath(week)]: [ok({ week_starting: week, groups: [GROUP] }), ok({ week_starting: week, groups: [GROUP] })],
      [iepWeekScoresPath()]: [ok({ scored: 2 })],
    });
    render(Scoring, { week });

    expect(await screen.findByRole("button", { name: /Score 1/ })).toHaveTextContent("Mixed");
    await userEvent.click(screen.getByRole("button", { name: /Score 1/ }));
    await userEvent.click(await screen.findByRole("option", { name: "4" }));
    await userEvent.click(screen.getByRole("button", { name: "Save Scores" }));

    expect(await screen.findByText("Scores saved.")).toBeInTheDocument();
    const calls = fetchMock.mock.calls as unknown as [string, RequestInit][];
    const put = calls.find(([, init]) => init?.method === "PUT");
    expect(JSON.parse(String(put![1].body))).toEqual({ week_starting: week, scores: [{ goal_id: G1, score: 4 }, { goal_id: G2, score: 4 }] });
  });

  it("reads the sent scores of a goal whose students are all locked, not No Score", () => {
    const sent = { ...GROUP, items: GROUP.items.map((item) => ({ ...item, locked: true, score: 4 })) };

    expect(everyoneScore(sent, draftOf([sent]))).toBe("4");
  });

  it("reads the score of a whole goal, and sets it for the students not locked", () => {
    const draft = draftOf([GROUP]);

    expect(everyoneScore(GROUP, draft)).toBe("MIXED");
    expect(everyoneScore(GROUP, withEveryone(GROUP, draft, 3))).toBe("3");
    expect(withEveryone(GROUP, draft, 3)[G3]).toBe(5);
    expect(everyoneScore(GROUP, withEveryone(GROUP, draft, null))).toBe("");
  });

  it("has no subtitle for the goals, only the title and the table", async () => {
    mockApi({ [iepWeekScoresPath(week)]: [ok({ week_starting: week, groups: [GROUP] })] });
    render(Scoring, { week });

    await screen.findByRole("table");
    expect(screen.queryByRole("heading", { level: 3 })).toBeNull();
    expect(screen.queryByText(/put the students in the box/)).toBeNull();
  });

  it("says when no goal of the week is ready to score", async () => {
    mockApi({ [iepWeekScoresPath(week)]: [ok({ week_starting: week, groups: [] })] });
    render(Scoring, { week });

    expect(await screen.findByText("No goal of this week is ready to score.")).toBeInTheDocument();
  });
});
