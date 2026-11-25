import { describe, expect, it } from "bun:test";
import { IepReportType } from "../generated/prisma/client";
import { buildSummarySnapshot, readGuardianCopy, toGuardianCopy, type IepReportSnapshot, type IepReportSnapshotGoal } from "../model/iep-report-model";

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

  it("gives the guardian the whole report as the sheet holds it, with the special note, and who the class and the teachers are", () => {
    const summary = sum([withNotes("2026-11-02"), withNotes("2026-11-09")]);

    const copy = toGuardianCopy(summary, { class_label: "Grade 1 Alpha", se_teachers: ["Bu Sari"] }, new Date("2026-12-01T00:00:00Z"));

    expect(copy).toMatchObject({ student: STUDENT, class_label: "Grade 1 Alpha", se_teachers: ["Bu Sari"], published_at: "2026-12-01T00:00:00.000Z", snapshot: summary });
    expect(JSON.stringify(copy)).toContain("Special");
  });

  it("reads the copy kept with a publication, and makes one again from the version for a publication kept before the copy held the whole report", () => {
    const source = week("2026-11-02", [goal("g1", "Greets")]).snapshot;
    const kept = toGuardianCopy(source, { class_label: "Grade 1", se_teachers: [] }, new Date("2026-12-01T00:00:00Z"));

    expect(readGuardianCopy(kept, source, new Date())).toBe(kept);
    expect(readGuardianCopy({ student: STUDENT, goals: [] }, source, new Date("2026-12-02T00:00:00Z"))).toMatchObject({ student: STUDENT, class_label: null, se_teachers: [], snapshot: source, published_at: "2026-12-02T00:00:00.000Z" });
  });
});

describe("where a goal sits in the IEP of the semester, in a summary", () => {
  const place = { short_goal: { id: "s1", number: "1.1" }, long_goal: { id: "l1", number: "1", area: "Area Membaca", statement: "Reads a text alone" } };

  it("is kept for a goal that carries on through the weeks", () => {
    const summary = sum([week("2026-11-02", [goal("g1", "Reads", { chain_id: CHAIN, ...place })]), week("2026-11-09", [goal("g2", "Reads", { chain_id: CHAIN, ...place })])]);

    expect(summary.goals[0]).toMatchObject(place);
  });
});
