import { describe, expect, it } from "bun:test";
import { IepReviewCommand } from "../constants/iep";
import { IEP_NARRATIVE_PARTS, IepNarrativePart, IEP_REVIEW_KIND, ReviewKind } from "../constants/iep-narrative";
import { LIMITS } from "../constants/limits";
import { IepReportType } from "../generated/prisma/client";
import { ClassNarrativeValidation as Phases } from "../validation/class-narrative-validation";
import { IepReportNarrativeValidation as V } from "../validation/iep-report-narrative-validation";

const GOAL = "11111111-1111-4111-8111-111111111111";
const USER = "22222222-2222-4222-8222-222222222222";
const ok = (type: IepReportType, part: IepNarrativePart, value: unknown) => V.value(type, part, value).ok;

describe("IEP narrative validation", () => {
  it("knows the cards of each kind of report and a review kind for each", () => {
    expect(IEP_NARRATIVE_PARTS.WEEKLY).toEqual([IepNarrativePart.STRENGTHS, IepNarrativePart.CHALLENGES, IepNarrativePart.SPECIAL_NOTE, IepNarrativePart.HOME_SCHOOL_POINTS]);
    expect(IEP_NARRATIVE_PARTS.MID_SEMESTER).toContain(IepNarrativePart.GOAL_NOTES);
    expect(IEP_NARRATIVE_PARTS.MONTHLY).toContain(IepNarrativePart.GOAL_NOTES);
    expect(IEP_NARRATIVE_PARTS.SEMESTER).toContain(IepNarrativePart.GOAL_NOTES);
    expect(Object.values(IepReportType).map((type) => IEP_REVIEW_KIND[type])).toEqual([ReviewKind.IEP_WEEKLY, ReviewKind.IEP_MONTHLY, ReviewKind.IEP_MID_SEMESTER, ReviewKind.IEP_SEMESTER]);
  });

  it("takes the words of a card within its limits and only for a report that has the card", () => {
    expect(ok("MONTHLY", IepNarrativePart.NARRATIVE, "Words.")).toBe(true);
    expect(ok("MONTHLY", IepNarrativePart.NARRATIVE, "x".repeat(LIMITS.IEP_NARRATIVE_MAX + 1))).toBe(false);
    expect(ok("MONTHLY", IepNarrativePart.NARRATIVE, 5)).toBe(false);
    expect(ok("WEEKLY", IepNarrativePart.NARRATIVE, "Words.")).toBe(false);
    expect(ok("MONTHLY", IepNarrativePart.STRENGTHS, "Words.")).toBe(false);
    expect(ok("WEEKLY", IepNarrativePart.STRENGTHS, "x".repeat(LIMITS.IEP_EVIDENCE_TEXT_MAX + 1))).toBe(false);
    expect(ok("WEEKLY", IepNarrativePart.SPECIAL_NOTE, "")).toBe(true);
    expect(ok("WEEKLY", IepNarrativePart.HOME_SCHOOL_POINTS, ["Read together."])).toBe(true);
    expect(ok("WEEKLY", IepNarrativePart.HOME_SCHOOL_POINTS, ["Two\nlines."])).toBe(false);
    expect(ok("WEEKLY", IepNarrativePart.HOME_SCHOOL_POINTS, Array.from({ length: LIMITS.IEP_POINTS_MAX + 1 }, () => "x"))).toBe(false);
    expect(ok("SEMESTER", IepNarrativePart.RECOMMENDATIONS, ["Practice at home."])).toBe(true);
    expect(ok("SEMESTER", IepNarrativePart.RECOMMENDATIONS, [""])).toBe(false);
    expect(ok("SEMESTER", IepNarrativePart.RECOMMENDATIONS, Array.from({ length: LIMITS.IEP_RECOMMENDATIONS_MAX + 1 }, () => "x"))).toBe(false);
  });

  it("takes one note for a goal in a mid semester report", () => {
    expect(ok("MID_SEMESTER", IepNarrativePart.GOAL_NOTES, [{ goal_id: GOAL, text: "Progress." }])).toBe(true);
    expect(ok("MID_SEMESTER", IepNarrativePart.GOAL_NOTES, [{ goal_id: GOAL, text: "A." }, { goal_id: GOAL, text: "B." }])).toBe(false);
    expect(ok("MID_SEMESTER", IepNarrativePart.GOAL_NOTES, [{ goal_id: "x", text: "A." }])).toBe(false);
    expect(ok("MID_SEMESTER", IepNarrativePart.GOAL_NOTES, [{ goal_id: GOAL, text: "" }])).toBe(false);
    expect(ok("MID_SEMESTER", IepNarrativePart.GOAL_NOTES, [{ goal_id: GOAL, text: "A.", extra: 1 }])).toBe(false);
  });

  it("checks the body to save a card, mark it done and decide", () => {
    expect(V.SAVE.safeParse({ expected_version: 1, value: "x" }).success).toBe(true);
    expect(V.SAVE.safeParse({ expected_version: 0, value: "x" }).success).toBe(false);
    expect(V.SAVE.safeParse({ expected_version: 1, value: "x", extra: 1 }).success).toBe(false);
    expect(V.PART_PARAMS.safeParse({ id: GOAL, part: "NARRATIVE" }).success).toBe(true);
    expect(V.PART_PARAMS.safeParse({ id: GOAL, part: "OTHER" }).success).toBe(false);
    expect(V.DONE.safeParse({ expected_version: 2 }).success).toBe(true);
    expect(V.DECISION.safeParse({ command: IepReviewCommand.APPROVE, expected_version: 1 }).success).toBe(true);
    expect(V.DECISION.safeParse({ command: IepReviewCommand.REQUEST_REVISION, expected_version: 1 }).success).toBe(false);
    expect(V.DECISION.safeParse({ command: IepReviewCommand.REQUEST_REVISION, comment: "Fix.", expected_version: 1 }).success).toBe(true);
    expect(V.DECISION.safeParse({ command: IepReviewCommand.APPROVE, comment: "x".repeat(LIMITS.IEP_REPORT_COMMENT_MAX + 1), expected_version: 1 }).success).toBe(false);
  });

  it("takes the phases of a unit for a kind of document, the class report when none is named", () => {
    const body = (extra: object) => ({ phases: [{ reviewer_ids: [USER] }], ...extra });
    expect(Phases.SET_PHASES.parse(body({})).kind).toBe(ReviewKind.CLASS_REPORT);
    expect(Phases.SET_PHASES.parse(body({ kind: "IEP_WEEKLY" })).kind).toBe(ReviewKind.IEP_WEEKLY);
    expect(Phases.SET_PHASES.safeParse(body({ kind: "OTHER" })).success).toBe(false);
    expect(Phases.CANDIDATES_QUERY.parse({}).kind).toBe(ReviewKind.CLASS_REPORT);
    expect(Phases.CANDIDATES_QUERY.parse({ kind: "IEP_SEMESTER" }).kind).toBe(ReviewKind.IEP_SEMESTER);
    expect(Phases.CANDIDATES_QUERY.safeParse({ kind: "x" }).success).toBe(false);
    expect(Phases.CANDIDATES_QUERY.safeParse({ extra: 1 }).success).toBe(false);
  });
});
