import { describe, expect, it } from "bun:test";
import { IepReportType } from "../generated/prisma/client";
import type { GuardianCopy } from "../model/iep-report-model";
import { guardianReportDocument, guardianReportFileName, guardianReportTitle, renderGuardianPdf } from "../utils/guardian-report-pdf";

const entry = (week: string, score: number, outcome: string) => ({ entry_id: `e${week}`, week_starting: week, goal_id: "g1", score, achievement_confirmed: false, strategy_support: "Visual cards and modelling", response_outcome: outcome });

const copy: GuardianCopy = {
  student: { id: "11111111-1111-4111-8111-111111111111", full_name: "Ana Putri" },
  report_type: IepReportType.MONTHLY,
  period_start: "2026-11-01",
  period_end: "2026-11-30",
  published_at: "2026-11-25T03:00:00.000Z",
  class_label: "Grade 1 Alpha",
  se_teachers: ["Bu Sari"],
  snapshot: {
    student: { id: "11111111-1111-4111-8111-111111111111", full_name: "Ana Putri" },
    report_type: IepReportType.MONTHLY,
    period_start: "2026-11-01",
    period_end: "2026-11-30",
    generated_at: "2026-11-24T00:00:00.000Z",
    goals: [{ goal_id: "g1", goal_number: 1, goal_version_id: "v1", goal_text: "Greets classmates\nWaits for a turn", strategy_support: "", status: "ACTIVE", latest_score: 3, evidence_count: 2 }],
    entries: [entry("2026-11-09", 2, "Greeted one classmate"), entry("2026-11-16", 3, "Greeted two classmates")],
    week_notes: [
      { week_starting: "2026-11-16", strengths: "Warm and eager", challenges: "A reminder at the door", special_note: "Moves to a new seat", home_school_points: ["Practise names at dinner"], photos: [{ attachment_id: "p1", name: "work.png" }] },
      { week_starting: "2026-11-09", strengths: "Calm", challenges: "", special_note: null, home_school_points: [] },
    ],
  },
};

describe("guardian report PDF", () => {
  it("lays out the sheet the staff print: the facts, each goal with its score, strategy and outcome, the guide, the notes with the special note", () => {
    const text = JSON.stringify(guardianReportDocument(copy));
    for (const word of ["Monthly IEP Progress Report", "Ana Putri", "Grade 1 Alpha", "1 Nov to 30 Nov 2026", "Bu Sari", "Greets classmates", "Waits for a turn", "Visual cards and modelling", "Greeted two classmates", "Progress by Week", "Greeted one classmate", "Scoring Guide", "3 (Developing)", "Warm and eager", "A reminder at the door", "Moves to a new seat", "Practise names at dinner", "Week 3", "Coordinator SE", "November 2026"]) expect(text).toContain(word);
  });

  it("names the long term goal over its goals by its number, with the area only of a report made while a goal had one", () => {
    const heading = (area?: string) => {
      const long_goal = { id: "l1", number: "1", ...(area ? { area } : {}), statement: "Reads a text alone" };
      const document = guardianReportDocument({ ...copy, snapshot: { ...copy.snapshot, goals: [{ ...copy.snapshot.goals[0]!, short_goal: { id: "s1", number: "1.1" }, long_goal }] } });
      return (document.content as { table?: { body: { text?: string; colSpan?: number }[][] } }[]).find((node) => node.table?.body[0]?.[0]?.text === "Long Term Goal 1")!.table!.body[0]!;
    };

    expect(heading()[0]!.colSpan).toBe(2);
    expect(heading()[1]).toEqual({});
    expect(heading("Area Membaca").map((cell) => cell.text)).toEqual(["Long Term Goal 1", "Area Membaca"]);
  });

  it("opens with the letterhead of the school, headings in a light ground of its colour with letters in it, and a footer on every page", () => {
    const document = guardianReportDocument(copy);
    const text = JSON.stringify(document);
    for (const word of ["MILLENNIA WORLD SCHOOL", "KINDERGARTEN | ELEMENTARY | JUNIOR HIGH", "<svg"]) expect(text).toContain(word);
    // The rainbow border is drawn behind every page.
    expect(document.background).toBeTypeOf("function");
    expect(text).toContain('"fillColor":"#f5e7e8","color":"#7e1518"');
    const footer = JSON.stringify((document.footer as (page: number, pages: number) => unknown)(2, 3));
    for (const word of ["Millennia World School | www.millenniaws.sch.id", "Confidential: written for the family of Ana Putri.", "Page 2 of 3"]) expect(footer).toContain(word);
  });

  it("marks the score of the latest week in its own column", () => {
    const goal = (guardianReportDocument(copy).content as { table?: { body: unknown[][] } }[]).find((node) => (node.table?.body[0]?.[0] as { text?: string } | undefined)?.text === "IEP Goal(s) addressed this period")!;

    // The tick is drawn (a polyline), not a letter.
    expect(goal.table!.body[1]!.slice(1).map((cell) => (cell && typeof cell === "object" && "canvas" in cell ? "tick" : cell))).toEqual(["", "", "tick", "", ""]);
    expect(JSON.stringify(goal.table!.body[1])).not.toContain('"text":"X"');
  });

  it("puts the photos under a heading of documentation only when there are photos to show", () => {
    expect(JSON.stringify(guardianReportDocument(copy))).not.toContain("E. Documentation");
    const jpeg = Buffer.from("/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=", "base64");
    expect(JSON.stringify(guardianReportDocument(copy, new Map([["p1", new Uint8Array(jpeg)]])))).toContain("E. Documentation");
  });

  it("makes a real PDF file with a plain name", async () => {
    const bytes = await renderGuardianPdf(copy);
    expect(Buffer.from(bytes).subarray(0, 5).toString()).toBe("%PDF-");
    expect(guardianReportFileName(copy)).toBe("Ana Putri - Monthly Report 2026-11-01 to 2026-11-30.pdf");
    expect(guardianReportFileName({ ...copy, student: { ...copy.student, full_name: 'A/na "Q"\n' } })).not.toMatch(/[/"\n]/);
    expect(guardianReportTitle(IepReportType.MID_SEMESTER)).toBe("Mid Semester Report");
  });

  it("words a month or a semester as a period, and a week as a week", () => {
    expect(JSON.stringify(guardianReportDocument(copy))).toContain("IEP Goal(s) addressed this period");
    expect(JSON.stringify(guardianReportDocument(copy))).toContain("Strengths Observed This Period");
    const weekly = JSON.stringify(guardianReportDocument({ ...copy, report_type: IepReportType.WEEKLY, snapshot: { ...copy.snapshot, report_type: IepReportType.WEEKLY } }));
    expect(weekly).toContain("IEP Goal(s) addressed this week");
    expect(weekly).toContain("Earlier Weeks");
    expect(weekly).not.toContain("this period");
  });

  it("puts the weeks of a semester under their months, the first month first, and the narrative of the teacher after the progress", () => {
    const entry = (week: string, score: number) => ({ entry_id: `e${week}`, week_starting: week, goal_id: "g1", score, achievement_confirmed: false, strategy_support: "Cards", response_outcome: `Greeted in ${week}` });
    const weeks = ["2026-09-14", "2026-07-13", "2026-08-10"];
    const semester: GuardianCopy = {
      ...copy,
      report_type: IepReportType.SEMESTER,
      snapshot: {
        ...copy.snapshot,
        report_type: IepReportType.SEMESTER,
        period_start: "2026-07-01",
        period_end: "2026-12-19",
        narrative: "Grew in greeting others.\nAsks for breaks.",
        recommendations: ["Practise names at dinner", "Read a story together"],
        entries: weeks.map((week, index) => entry(week, index + 1)),
        week_notes: weeks.map((week) => ({ week_starting: week, strengths: `Warm ${week}`, challenges: "", special_note: null, home_school_points: [] })),
      },
    };
    const text = JSON.stringify(guardianReportDocument(semester));

    const at = (word: string) => text.indexOf(word);
    expect(at("July 2026")).toBeGreaterThan(-1);
    expect(at("July 2026")).toBeLessThan(at("August 2026"));
    expect(at("August 2026")).toBeLessThan(at("September 2026"));
    // The semester keeps the Narrative Summary; after the scores come the words of the teacher and what the parents are asked to do.
    expect(text).toContain("Quantitative Progress Monitoring");
    expect(text).toContain("Narrative Summary");
    expect(text).toContain("Grew in greeting others.");
    expect(at("Narrative Summary")).toBeGreaterThan(at("Scoring Guide"));
    expect(at("Recommendations for Parents")).toBeGreaterThan(at("Narrative Summary"));
    expect(at("Practise names at dinner")).toBeGreaterThan(at("Recommendations for Parents"));
    expect(JSON.stringify(guardianReportDocument(copy))).not.toContain("Narrative Summary");
    expect(JSON.stringify(guardianReportDocument(copy))).not.toContain("Recommendations for Parents");
  });

  it("calls the words of the teacher about a month its descriptive observation, and about a week has no such section", () => {
    const month: GuardianCopy = { ...copy, snapshot: { ...copy.snapshot, narrative: "A steady month.", recommendations: ["Read together"] } };

    const text = JSON.stringify(guardianReportDocument(month));

    expect(text).toContain("Descriptive Observation");
    expect(text).not.toContain("Narrative Summary");
    expect(text).toContain("Recommendations for Parents");
    expect(text).toContain("A. Quantitative Progress Monitoring");
    const weekly = JSON.stringify(guardianReportDocument({ ...month, report_type: IepReportType.WEEKLY, snapshot: { ...month.snapshot, report_type: IepReportType.WEEKLY } }));
    expect(weekly).toContain("A. Progress Monitoring");
  });

  it("says under each goal of a mid semester report what the teacher wrote of it, and does it for no other report", () => {
    const goalId = copy.snapshot.goals[0]!.goal_id;
    const mid: GuardianCopy = { ...copy, report_type: IepReportType.MID_SEMESTER, snapshot: { ...copy.snapshot, report_type: IepReportType.MID_SEMESTER, goal_notes: [{ goal_id: goalId, text: "Kondisi awal baik.\nPerkembangan positif." }] } };

    const text = JSON.stringify(guardianReportDocument(mid));

    expect(text).toContain("Goal Achievement");
    expect(text).toContain("Perkembangan positif.");
    expect(JSON.stringify(guardianReportDocument({ ...mid, report_type: IepReportType.MONTHLY }))).not.toContain("Goal Achievement");
  });

  it("lays the mid semester report out as the school writes it: the goals, the scores marked, each goal said and the parents asked, with no weeks and no photos", () => {
    const goalId = copy.snapshot.goals[0]!.goal_id;
    const mid: GuardianCopy = { ...copy, report_type: IepReportType.MID_SEMESTER, snapshot: { ...copy.snapshot, report_type: IepReportType.MID_SEMESTER, goal_notes: [{ goal_id: goalId, text: "Kondisi awal baik.\nPerkembangan positif." }], recommendations: ["Baca bersama setiap malam"] } };

    const text = JSON.stringify(guardianReportDocument(mid));

    for (const word of ["Mid Semester IEP Progress Report", "A. Goals", "Scores by Month", "Perkembangan positif.", "D. Recommendations for Parents", "Baca bersama setiap malam", "Scoring Guide"]) expect(text).toContain(word);
    for (const word of ["Progress by Week", "Documentation", "Strengths Observed This Period"]) expect(text).not.toContain(word);
    expect(JSON.stringify(guardianReportDocument({ ...mid, report_type: IepReportType.MONTHLY }))).toContain("Strengths Observed This Period");
  });

  it("marks the score of each earlier week under its number, as the table of the goal does, and not as a figure", () => {
    const entry = (week: string, score: number) => ({ entry_id: `e${week}`, week_starting: week, goal_id: copy.snapshot.goals[0]!.goal_id, score, achievement_confirmed: false, strategy_support: "Cards", response_outcome: `Greeted in ${week}` });
    const monthly: GuardianCopy = { ...copy, report_type: IepReportType.MONTHLY, snapshot: { ...copy.snapshot, report_type: IepReportType.MONTHLY, entries: [entry("2026-09-07", 2), entry("2026-09-14", 4)] } };

    const table = (guardianReportDocument(monthly).content as { table?: { body: { text?: string; canvas?: unknown }[][] } }[]).flatMap((node) => (node.table ? [node.table.body] : [])).find((body) => body[0]?.some((cell) => cell.text === "Response/Outcome" && body[0]!.length === 7))!;

    expect(table[0]!.map((cell) => cell.text)).toEqual(["Period", "1", "2", "3", "4", "5", "Response/Outcome"]);
    // The weeks are the rows of seven cells that are not a heading of a month; a drawn tick is a cell with a canvas.
    const marks = table.slice(1).filter((row) => row.length === 7 && !(row[0] as { colSpan?: number }).colSpan).map((row) => row.slice(1, 6).map((cell) => (typeof cell === "object" && "canvas" in cell ? "tick" : "")));
    expect(marks).toEqual([["", "tick", "", "", ""], ["", "", "", "tick", ""]]);
  });

  it("sets the notes of the weeks in a table for each part, a row for each week under its month with its name in a narrow column", () => {
    const week = (day: string, strengths: string) => ({ week_starting: day, strengths, challenges: "", special_note: null, home_school_points: [] });
    const monthly: GuardianCopy = { ...copy, report_type: IepReportType.MONTHLY, snapshot: { ...copy.snapshot, report_type: IepReportType.MONTHLY, period_start: "2026-09-01", period_end: "2026-10-31", week_notes: [week("2026-09-07", "Calm at the start"), week("2026-10-05", "Read aloud")] } };

    const tables = (guardianReportDocument(monthly).content as { table?: { body: { text?: string }[][] } }[]).flatMap((node) => (node.table ? [node.table.body] : []));
    const strengths = tables.find((body) => body[0]?.[0]?.text === "B. Strengths Observed This Period")!;

    expect(strengths.map((row) => row[0]!.text)).toEqual(["B. Strengths Observed This Period", "September 2026", "Week 1", "October 2026", "Week 1"]);
    expect(tables.some((body) => body[0]?.[0]?.text?.startsWith("C. "))).toBe(false);
  });
});
