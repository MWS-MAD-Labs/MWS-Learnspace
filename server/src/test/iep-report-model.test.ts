import { describe, expect, it } from "bun:test";
import { IepReportType } from "../generated/prisma/client";
import { buildSummarySnapshot, toParentSafeReport, type IepReportSnapshot, type IepReportSnapshotGoal } from "../model/iep-report-model";

const STUDENT = { id: "5d2c0000-0000-4000-8000-000000000001", full_name: "Ana" };
const CHAIN = "aaaa0000-0000-4000-8000-000000000001";

const goal = (id: string, text: string, over: Partial<IepReportSnapshotGoal> = {}): IepReportSnapshotGoal => ({
  goal_id: id,
  goal_version_id: `${id}-v`,
  goal_text: text,
  strategy_support: "Cards",
  status: "ACTIVE",
  latest_score: 3,
  evidence_count: 1,
  ...over,
});

const week = (start: string, goals: IepReportSnapshotGoal[]): { snapshot: IepReportSnapshot; plan: { period_start: string; period_end: string; weeks: number }; report: { id: string; version: number } } => ({
  snapshot: {
    student: STUDENT,
    report_type: IepReportType.WEEKLY,
    period_start: start,
    period_end: start,
    generated_at: "2026-11-01T00:00:00.000Z",
    goals,
    entries: goals.map((item) => ({
      entry_id: `${item.goal_id}-e`,
      week_starting: start,
      goal_id: item.goal_id,
      score: item.latest_score,
      achievement_confirmed: false,
      strategy_support: "x",
      response_outcome: "y",
    })),
  },
  plan: { period_start: start, period_end: start, weeks: 1 },
  report: { id: `${start}-report`, version: 1 },
});

const sum = (sources: ReturnType<typeof week>[]) => buildSummarySnapshot(STUDENT, IepReportType.MONTHLY, { start: "2026-11-01", end: "2026-11-30" }, sources, sources.length, new Date("2026-12-01T00:00:00Z"));

describe("a summary follows a goal by its chain, not by its words", () => {
  it("keeps a goal whose words were changed on the way as one goal, with the newest words and every week", () => {
    const summary = sum([
      week("2026-11-02", [goal("g1", "Greets a classmate by name", { chain_id: CHAIN })]),
      week("2026-11-09", [goal("g2", "Greets a classmate by name", { chain_id: CHAIN })]),
      week("2026-11-16", [goal("g3", "Greets a classmate and says their name", { chain_id: CHAIN, latest_score: 5 })]),
    ]);

    expect(summary.goals).toHaveLength(1);
    expect(summary.goals[0]).toMatchObject({ goal_id: "g1", goal_text: "Greets a classmate and says their name", evidence_count: 3, latest_score: 5 });
    expect(new Set(summary.entries.map((entry) => entry.goal_id))).toEqual(new Set(["g1"]));
  });

  it("keeps two goals apart even when their words are the same, when their chains differ", () => {
    const summary = sum([week("2026-11-02", [goal("g1", "Same words", { chain_id: CHAIN }), goal("g2", "Same words", { chain_id: "bbbb0000-0000-4000-8000-000000000002" })])]);

    expect(summary.goals).toHaveLength(2);
  });

  it("falls back to the words for snapshots made before chains", () => {
    const summary = sum([week("2026-11-02", [goal("g1", "Old words")]), week("2026-11-09", [goal("g2", "Old words")]), week("2026-11-16", [goal("g3", "Other words")])]);

    expect(summary.goals.map((item) => [item.goal_text, item.evidence_count])).toEqual([["Old words", 2], ["Other words", 1]]);
  });
});

describe("the number of a goal in a summary", () => {
  it("is that of the goal the weeks were carried on from, the newest week's", () => {
    const summary = sum([week("2026-11-02", [goal("g1", "Greets", { chain_id: CHAIN, goal_number: 2 })]), week("2026-11-09", [goal("g2", "Greets", { chain_id: CHAIN, goal_number: 2 })])]);

    expect(summary.goals[0]!.goal_number).toBe(2);
  });
});

describe("the notes of the week in a report", () => {
  const notes = (start: string, over: Partial<NonNullable<IepReportSnapshot["week_notes"]>[number]> = {}) => ({ week_starting: start, strengths: `Strengths ${start}`, challenges: `Challenges ${start}`, special_note: `Special ${start}`, home_school_points: [`Home ${start}`], ...over });
  const withNotes = (start: string) => {
    const source = week(start, [goal("g1", "Greets")]);
    return { ...source, snapshot: { ...source.snapshot, week_notes: [notes(start)] } };
  };

  it("sums up the notes of every week in the order of the weeks", () => {
    const summary = sum([withNotes("2026-11-09"), withNotes("2026-11-02")]);

    expect(summary.week_notes?.map((item) => item.week_starting)).toEqual(["2026-11-02", "2026-11-09"]);
  });

  it("leaves out a week that starts in another month than the days the summary sums up", () => {
    const summary = sum([withNotes("2026-10-26"), withNotes("2026-11-02"), withNotes("2026-12-01")]);

    expect(summary.week_notes?.map((item) => item.week_starting)).toEqual(["2026-11-02"]);
  });

  it("gives the guardian the notes of the latest week as points, and never the special note", () => {
    const summary = sum([withNotes("2026-11-02"), withNotes("2026-11-09")]);

    const safe = toParentSafeReport(summary, new Date("2026-12-01T00:00:00Z"));

    expect(safe).toMatchObject({ strengths: "Strengths 2026-11-09", challenges: "Challenges 2026-11-09", home_school_points: ["Home 2026-11-09"] });
    expect(JSON.stringify(safe)).not.toContain("Special");
  });

  it("reads the notes of a snapshot made before they were written once for the week from its latest entry", () => {
    const source = week("2026-11-02", [goal("g1", "Greets")]);
    const old = { ...source.snapshot, entries: source.snapshot.entries.map((entry) => ({ ...entry, strengths: "Warm", support_needs: "A reminder", home_school_connection: "Practise\n\nRead together" })) };

    const safe = toParentSafeReport(old, new Date("2026-12-01T00:00:00Z"));

    expect(safe).toMatchObject({ strengths: "Warm", challenges: "A reminder", home_school_points: ["Practise", "Read together"] });
  });
});

describe("where a goal sits in the IEP of the semester, in a summary", () => {
  const place = { short_goal: { id: "s1", number: "1.1" }, long_goal: { id: "l1", number: "1", area: "Area Membaca", statement: "Reads a text alone" } };

  it("is kept for a goal that carries on through the weeks", () => {
    const summary = sum([week("2026-11-02", [goal("g1", "Reads", { chain_id: CHAIN, ...place })]), week("2026-11-09", [goal("g2", "Reads", { chain_id: CHAIN, ...place })])]);

    expect(summary.goals[0]).toMatchObject(place);
  });
});
