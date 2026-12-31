import { describe, expect, it } from "bun:test";
import { ClassNarrativeValidation as V } from "../validation/class-narrative-validation";
import { ClassReportCommand } from "../constants/class-report";
import { LIMITS } from "../constants/limits";

const ANA = "11111111-1111-4111-8111-111111111111";
const BIMA = "22222222-2222-4222-8222-222222222222";
const named = { level: 3, is_rest: false, student_ids: [ANA], texts: { accomplishments: "#N did well." } };
const rest = { level: 2, is_rest: true, student_ids: [], texts: { accomplishments: "#N is learning." } };
const summaryGroups = [{ ...named, level: 1 }, rest, { ...named, level: 3, student_ids: [BIMA] }];
const save = (groups: unknown[], extra: object = {}) => V.SAVE_SUBJECT.safeParse({ expected_version: 0, focus: "Focus.", groups, ...extra });

describe("narrative validation", () => {
  it("accepts a named group with the rest, and a subject with no group yet", () => {
    expect(save([named, rest]).success).toBe(true);
    expect(save([]).success).toBe(true);
  });

  it("refuses a level twice, two groups of the rest, and a student in two groups", () => {
    expect(save([named, { ...rest, level: 3 }]).success).toBe(false);
    expect(save([rest, { ...rest, level: 1 }]).success).toBe(false);
    expect(save([named, { ...named, level: 1 }]).success).toBe(false);
    expect(save([named, { ...named, level: 1, student_ids: [BIMA] }]).success).toBe(true);
  });

  it("refuses a group of the rest that names students, a group with none, and a level out of any scale", () => {
    expect(save([{ ...rest, student_ids: [ANA] }]).success).toBe(false);
    expect(save([{ ...named, student_ids: [] }]).success).toBe(false);
    // A unit may have four levels; the service holds a group to the scale of the unit.
    expect(save([{ ...named, level: 4 }]).success).toBe(true);
    expect(save([{ ...named, level: LIMITS.SCALE_LEVELS_MAX + 1 }]).success).toBe(false);
    expect(save([{ ...named, level: 0 }]).success).toBe(false);
  });

  it("holds each text to its limit, and refuses a part that is not one", () => {
    expect(save([{ ...named, texts: { accomplishments: "x".repeat(LIMITS.REPORT_TEXT_MAX + 1) } }]).success).toBe(false);
    expect(save([{ ...named, texts: { closing: "x".repeat(LIMITS.REPORT_CLOSING_MAX + 1) } }]).success).toBe(false);
    expect(save([{ ...named, texts: { closing: "x".repeat(LIMITS.REPORT_CLOSING_MAX) } }]).success).toBe(true);
    expect(save([{ ...named, texts: { other: "Hi." } }]).success).toBe(false);
    expect(save([{ ...named, texts: { accomplishments: "   " } }]).success).toBe(false);
    expect(save([{ ...named, extra: 1 }]).success).toBe(false);
    expect(save([named], { focus: "x".repeat(LIMITS.REPORT_FOCUS_MAX + 1) }).success).toBe(false);
  });

  it("limits the general focus and accepts saving either summary section on its own", () => {
    const rest = { level: 2, is_rest: true, student_ids: [], texts: {} };
    const summary = (focus_general: unknown) => V.SAVE_SUMMARY.safeParse({ expected_version: 0, focus_general, groups: summaryGroups });
    expect(summary("x".repeat(LIMITS.REPORT_FOCUS_GENERAL_MAX)).success).toBe(true);
    expect(summary("x".repeat(LIMITS.REPORT_FOCUS_GENERAL_MAX + 1)).success).toBe(false);
    expect(V.SAVE_SUMMARY.safeParse({ expected_version: 0, groups: summaryGroups }).success).toBe(true);
    expect(V.SAVE_SUMMARY.safeParse({ expected_version: 0, focus_general: "This month." }).success).toBe(true);
    expect(V.SAVE_SUMMARY.safeParse({ expected_version: 0 }).success).toBe(false);
    expect(summary(5).success).toBe(false);
    expect(V.SAVE_SUMMARY.safeParse({ expected_version: 0, focus_general: "Focus.", groups: [rest] }).success).toBe(false);
  });

  it("saves an incomplete three-level summary as a draft", () => {
    const empty = (level: number) => ({ level, is_rest: false, student_ids: [], texts: {} });
    expect(V.SAVE_SUMMARY.safeParse({ expected_version: 0, focus_general: "", groups: [empty(1), empty(2), empty(3)] }).success).toBe(true);
  });

  it("holds the groups and the students of a group to their limits", () => {
    const many = Array.from({ length: LIMITS.NARRATIVE_STUDENTS_MAX + 1 }, (_, index) => `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`);
    expect(save([{ ...named, student_ids: many }]).success).toBe(false);
    expect(save([named, rest, { ...named, level: 1, student_ids: [BIMA] }, { ...named, level: 1, student_ids: [BIMA] }]).success).toBe(false);
  });

  it("needs the reason to send it back, not to approve, and a reason for a custom part", () => {
    expect(V.DECIDE.safeParse({ command: ClassReportCommand.APPROVE, expected_version: 1 }).success).toBe(true);
    expect(V.DECIDE.safeParse({ command: ClassReportCommand.REQUEST_REVISION, expected_version: 1 }).success).toBe(false);
    expect(V.DECIDE.safeParse({ command: ClassReportCommand.REQUEST_REVISION, comment: "Fix grammar.", expected_version: 1 }).success).toBe(true);
    expect(V.CUSTOM_REASON.safeParse("  ").success).toBe(false);
    expect(V.CUSTOM_REASON.safeParse("x".repeat(LIMITS.NARRATIVE_CUSTOM_REASON_MAX + 1)).success).toBe(false);
    expect(V.CUSTOM_REASON.safeParse("Needs a different focus.").success).toBe(true);
  });

  it("accepts only the version when a subject teacher marks Learning Objectives not applicable", () => {
    expect(V.NOT_APPLICABLE.safeParse({ expected_version: 2 }).success).toBe(true);
    expect(V.NOT_APPLICABLE.safeParse({ expected_version: 2, reason: "Not needed." }).success).toBe(false);
    expect(V.NOT_APPLICABLE.safeParse({ expected_version: 2, extra: true }).success).toBe(false);
  });

  it("writes one part of one student with a reason", () => {
    const own = { field: "accomplishments", subject_id: ANA, text: "Own words.", reason: "Led it." };
    expect(V.EDIT.safeParse(own).success).toBe(true);
    // Whether the subject is named is for the kind of report to say: a highlight names it, a homeroom part does not, an activity of a semester always does.
    expect(V.EDIT.safeParse({ ...own, field: "closing" }).success).toBe(true);
    expect(V.EDIT.safeParse({ ...own, field: "closing", subject_id: undefined }).success).toBe(true);
    expect(V.EDIT.safeParse({ ...own, field: "closing", subject_id: undefined, text: "x".repeat(LIMITS.REPORT_CLOSING_MAX + 1) }).success).toBe(false);
    expect(V.EDIT.safeParse({ ...own, reason: "" }).success).toBe(false);
    expect(V.RESET.safeParse({ field: "accomplishments", subject_id: ANA }).success).toBe(true);
    expect(V.RESET.safeParse({ field: "accomplishments" }).success).toBe(true);
  });

  it("takes review phases that hold distinct reviewers, within the limits", () => {
    const ids = Array.from({ length: LIMITS.REVIEWERS_PER_PHASE_MAX + 1 }, (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`);
    const phase = (...reviewer_ids: string[]) => ({ reviewer_ids });
    // Every report has a review and a sign-off.
    expect(V.SET_PHASES.safeParse({ phases: [phase(ANA, BIMA)] }).error?.issues[0]?.message).toBe("Set at least one review phase, and the Principal Sign-off as the last phase");
    for (const kind of ["CLASS_MID_SEMESTER", "CLASS_SEMESTER", "IEP_MONTHLY", "IEP_MID_SEMESTER", "IEP_SEMESTER"]) expect(V.SET_PHASES.safeParse({ kind, phases: [phase(ANA)] }).success).toBe(false);
    expect(V.SET_PHASES.safeParse({ kind: "IEP_MONTHLY", phases: [phase(ANA), phase(BIMA)] }).success).toBe(true);
    expect(V.SET_PHASES.safeParse({ phases: [phase(ANA), phase(BIMA)] }).success).toBe(true);
    expect(V.SET_PHASES.safeParse({ phases: [] }).success).toBe(false);
    expect(V.SET_PHASES.safeParse({ phases: [phase()] }).success).toBe(false);
    expect(V.SET_PHASES.safeParse({ phases: [phase(ANA, ANA)] }).success).toBe(false);
    expect(V.SET_PHASES.safeParse({ phases: [phase(ANA), phase(ANA)] }).success).toBe(false);
    expect(V.SET_PHASES.safeParse({ phases: [phase("not-an-id")] }).success).toBe(false);
    expect(V.SET_PHASES.safeParse({ phases: [phase(...ids)] }).success).toBe(false);
    expect(V.SET_PHASES.safeParse({ phases: [{ reviewer_ids: [ANA], extra: 1 }] }).success).toBe(false);
    expect(V.SET_PHASES.safeParse({ phases: [phase(ANA)], extra: 1 }).success).toBe(false);
    const many = Array.from({ length: LIMITS.REVIEW_PHASES_MAX + 1 }, (_, i) => phase(ids[i]!));
    expect(V.SET_PHASES.safeParse({ phases: many }).success).toBe(false);
    expect(V.SET_PHASES.safeParse({ phases: many.slice(0, LIMITS.REVIEW_PHASES_MAX) }).success).toBe(true);
  });
});

describe("a point of a revision marked by the writer", () => {
  it("needs the question when it is unclear, and nothing when it is fixed", () => {
    expect(V.REVISION_ITEM.safeParse({ status: "UNCLEAR", note: "  " }).success).toBe(false);
    expect(V.REVISION_ITEM.safeParse({ status: "UNCLEAR", note: "Which part?" }).success).toBe(true);
    expect(V.REVISION_ITEM.safeParse({ status: "RESOLVED" }).success).toBe(true);
    expect(V.REVISION_ITEM.safeParse({ status: "OPEN" }).success).toBe(false);
    expect(V.REVISION_ITEM.safeParse({ status: "UNCLEAR", note: "x".repeat(LIMITS.REPORT_COMMENT_MAX + 1) }).success).toBe(false);
  });
});

describe("a reply of the editor to an unclear point", () => {
  it("names the point it answers, and nothing more", () => {
    const item = (reply_to: unknown) => ({ command: "REQUEST_REVISION", comment: "Clearer.", expected_version: 1, targets: [{ scope: "SUMMARY" }], revision_items: [{ target: { scope: "SUMMARY" }, comment: "Clearer.", reply_to }] });
    const id = "5a000000-0000-4000-8000-000000000001";
    expect(V.DECIDE.safeParse(item({ review_id: id, item_index: 0 })).success).toBe(true);
    expect(V.DECIDE.safeParse(item({ review_id: "nope", item_index: 0 })).success).toBe(false);
    expect(V.DECIDE.safeParse(item({ review_id: id, item_index: 20 })).success).toBe(false);
    expect(V.DECIDE.safeParse(item({ review_id: id, item_index: 0, extra: 1 })).success).toBe(false);
    // The writer marks a point; only the editor closes one.
    expect(V.REVISION_ITEM.safeParse({ status: "CLOSED" }).success).toBe(false);
  });
});

