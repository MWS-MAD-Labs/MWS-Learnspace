import { describe, expect, it, vi } from "vitest";
import { LoadStatus } from "#lib/constants/academic.ts";
import { REVIEW_KIND_LABEL, ReviewBlock, ReviewGroup, ReviewKind, ReviewScope } from "#lib/constants/class-narrative.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { ReportSubjectsAdminState } from "#lib/stores/report-subjects-admin.svelte.ts";
import { reviewPhaseName } from "#lib/utils/class-narrative.ts";
import { chainWarnings, reviewUnitGroups } from "#lib/utils/report-subjects.ts";
import type { GradeSetup } from "#lib/validation/class-report.ts";

const saveCall = vi.hoisted(() => vi.fn(async () => ({ status: "OK", data: true })));
vi.mock("#lib/api/class-report-api.ts", async (actual) => ({
  ...(await actual<object>()),
  saveReviewChain: saveCall,
  fetchReviewCandidates: vi.fn(async () => ({ status: "OK", data: [] })),
  fetchGradeSetup: vi.fn(async () => ({ status: "OK", data: null })),
}));

const UNIT = "6c000000-0000-4000-8000-000000000001";
const [EDITOR, PRINCIPAL, OUTSIDER] = ["6c000000-0000-4000-8000-000000000002", "6c000000-0000-4000-8000-000000000003", "6c000000-0000-4000-8000-000000000004"];

const editor = { id: EDITOR, name: "Editor", can_review: true, can_sign_off: false };
const principal = { id: PRINCIPAL, name: "Principal", can_review: false, can_sign_off: true };

const adminWith = () => {
  const admin = new ReportSubjectsAdminState();
  admin.status = LoadStatus.OK;
  admin.setup = {
    subjects: [],
    grades: [],
    units: [
      {
        id: UNIT,
        name: "Kindergarten",
        phases: [],
        chains: [
          { kind: ReviewKind.CLASS_REPORT, phases: [], versions: [], missing: ReviewBlock.NO_PHASES, waiting: [], classes: [] },
          { kind: ReviewKind.CLASS_MID_SEMESTER, phases: [{ position: 0, name: "Editor Review", reviewers: [{ id: EDITOR, name: "Editor" }] }, { position: 1, name: "Principal Sign-off", reviewers: [{ id: PRINCIPAL, name: "Principal" }] }], versions: [], missing: null, waiting: [], classes: [] },
          { kind: ReviewKind.CLASS_SEMESTER, phases: [], versions: [], missing: ReviewBlock.NO_PHASES, waiting: [], classes: [] },
        ],
      },
    ],
  } as unknown as GradeSetup;
  admin.unitId = UNIT;
  return admin;
};

describe("the review phases of the class reports", () => {
  it("offers a chain for each report: monthly, Mid Semester and Semester", () => {
    expect([ReviewKind.CLASS_REPORT, ReviewKind.CLASS_MID_SEMESTER, ReviewKind.CLASS_SEMESTER].map((kind) => REVIEW_KIND_LABEL[kind])).toEqual(["Monthly", "Mid Semester", "Semester"]);
  });

  it("names a phase by its place: the editor alone, the reviews counted, the last one the sign-off", () => {
    const names = (count: number) => Array.from({ length: count }, (_, at) => reviewPhaseName(at, count));
    expect(names(1)).toEqual(["Editor Review"]);
    expect(names(2)).toEqual(["Editor Review", "Principal Sign-off"]);
    expect(names(3)).toEqual(["Review 1", "Review 2", "Principal Sign-off"]);
  });

  it("keeps the one phase of the IEP Weekly apart: not pasted into the other reports, nor theirs into it", () => {
    const admin = adminWith();
    admin.showKind(ReviewKind.IEP_MONTHLY);
    admin.setReviewers(0, [EDITOR]);
    admin.copyPhases();
    admin.showKind(ReviewKind.IEP_SEMESTER);
    expect(admin.canPaste).toBe(true);
    admin.showKind(ReviewKind.IEP_WEEKLY);
    expect([admin.phases, admin.phaseNameOf(0), admin.canAddPhase, admin.canPaste]).toEqual([[[]], "Reviewer", false, false]);
  });

  it("sets the Plan IEP as the reports are, and says who approves it while no phases are set", async () => {
    const admin = adminWith();
    admin.showGroup(ReviewGroup.IEP);
    expect([admin.kind, admin.phaseNameOf(0), admin.phaseNameOf(1), admin.canAddPhase, admin.hasPeriods]).toEqual([ReviewKind.IEP_PROGRAM, "Editor Review", "Principal Sign-off", true, false]);
    expect(admin.unsetNote).toBe("No phases are set yet: the IEP coordinators of the unit approve the Plan IEP.");
    admin.setReviewers(0, [EDITOR]);
    admin.setReviewers(1, [PRINCIPAL]);
    const ask = vi.spyOn(confirm, "ask").mockResolvedValue(false);
    await admin.saveChain();
    expect(ask.mock.calls.at(-1)![0].message).toMatch(/^Plan IEP documents of Kindergarten are reviewed in 2 phases\. Those under review now go on from the first phase that changed/);
    admin.copyPhases();
    admin.setReviewers(0, []);
    expect(admin.canPaste).toBe(true);
  });

  it("warns when none of the reviewers of the weeks can review any more, and not while none is set", () => {
    const unit = (missing: ReviewBlock | null) => ({ id: UNIT, name: "Kindergarten", phases: [], chains: [{ kind: ReviewKind.IEP_WEEKLY, phases: [], versions: [], missing, waiting: [], classes: [] }] }) as unknown as GradeSetup["units"][number];
    expect(chainWarnings(unit(null), ReviewGroup.IEP, ReviewKind.IEP_WEEKLY)).toEqual([]);
    expect(chainWarnings(unit(ReviewBlock.NO_REVIEWER_LEFT), ReviewGroup.IEP, ReviewKind.IEP_WEEKLY)).toEqual(["None of the reviewers set can review an IEP any more, so the weeks wait. Pick another reviewer."]);
  });

  it("starts a class report with an empty review and sign-off, adds reviews before the sign-off, and saves the reviewers only", async () => {
    const admin = adminWith();
    admin.showKind(ReviewKind.CLASS_SEMESTER);
    expect([admin.phases.length, admin.phaseNameOf(0), admin.phaseNameOf(1)]).toEqual([2, "Editor Review", "Principal Sign-off"]);
    // Nothing picked yet: no error, and nothing to save.
    expect([admin.phaseError(0), admin.phaseError(1), admin.chainDirty, admin.canSaveChain]).toEqual([undefined, undefined, false, false]);
    admin.setReviewers(0, [EDITOR]);
    expect(admin.phaseError(1)).toBe("Choose who signs off before saving");
    expect(admin.canSaveChain).toBe(false);
    admin.setReviewers(1, [PRINCIPAL]);
    admin.addPhase();
    expect(admin.phases).toEqual([[EDITOR], [], [PRINCIPAL]]);
    expect([0, 1, 2].map((index) => admin.phaseNameOf(index))).toEqual(["Review 1", "Review 2", "Principal Sign-off"]);
    expect(admin.canSaveChain).toBe(false);
    admin.removePhase(1);
    vi.spyOn(confirm, "ask").mockResolvedValue(true);
    await admin.saveChain();
    expect(saveCall).toHaveBeenCalledWith(UNIT, ReviewKind.CLASS_SEMESTER, [[EDITOR], [PRINCIPAL]], null);
  });

  it("keeps the sign-off last and at least one review before it", () => {
    const admin = adminWith();
    admin.showKind(ReviewKind.CLASS_REPORT);
    expect([admin.canRemovePhase(0), admin.canRemovePhase(1)]).toEqual([false, false]);
    admin.addPhase();
    admin.phases = [[EDITOR], [OUTSIDER], [PRINCIPAL]];
    expect([0, 1, 2].map((index) => admin.canRemovePhase(index))).toEqual([true, true, false]);
    expect([0, 1, 2].map((index) => admin.canMovePhase(index, -1))).toEqual([false, true, false]);
    expect([0, 1, 2].map((index) => admin.canMovePhase(index, 1))).toEqual([true, false, false]);
    admin.movePhase(1, 1);
    admin.removePhase(2);
    expect(admin.phases).toEqual([[EDITOR], [OUTSIDER], [PRINCIPAL]]);
    admin.movePhase(0, 1);
    expect(admin.phases).toEqual([[OUTSIDER], [EDITOR], [PRINCIPAL]]);
    // An IEP report is set the same way.
    const iep = adminWith();
    iep.showKind(ReviewKind.IEP_MONTHLY);
    expect([iep.phases.length, iep.phaseNameOf(1), iep.canRemovePhase(0), iep.canRemovePhase(1)]).toEqual([2, "Principal Sign-off", false, false]);
    iep.addPhase();
    expect([iep.phaseNameOf(1), iep.phaseNameOf(2)]).toEqual(["Review 2", "Principal Sign-off"]);
  });

  it("offers each phase only who holds its permission, and holds Save while a picked reviewer does not fit", () => {
    const admin = adminWith();
    admin.showKind(ReviewKind.CLASS_REPORT);
    admin.candidates = [editor, principal, { id: OUTSIDER, name: "Vice", can_review: true, can_sign_off: false }];
    expect(admin.optionsFor(0).map((row) => row.label)).toEqual(["Editor", "Vice"]);
    expect(admin.optionsFor(1).map((row) => row.label)).toEqual(["Principal"]);
    admin.setReviewers(0, [EDITOR]);
    admin.setReviewers(1, [PRINCIPAL]);
    expect([admin.phaseError(0), admin.phaseError(1), admin.canSaveChain]).toEqual([undefined, undefined, true]);
    // Someone who only reviews, set as the last phase before a sign-off was asked for: it says so and Save waits.
    admin.phases = [[EDITOR], [OUTSIDER]];
    expect(admin.phaseError(1)).toBe("Only the principal (report.approve) can sign off");
    expect(admin.canSaveChain).toBe(false);
    // The IEP names its own permissions.
    const iep = adminWith();
    iep.showKind(ReviewKind.IEP_MONTHLY);
    iep.candidates = [editor, principal];
    iep.phases = [[PRINCIPAL], [EDITOR]];
    expect([iep.phaseError(0), iep.phaseError(1)]).toEqual(["Only people who manage IEPs (iep.manage) can review", "Only the principal (iep.approve) can sign off"]);
  });

  it("copies the phases of one report into another of the same group, never from General into IEP", () => {
    const admin = adminWith();
    admin.showKind(ReviewKind.CLASS_MID_SEMESTER);
    expect(admin.canPaste).toBe(false);
    admin.copyPhases();
    // Pasting the same phases back changes nothing.
    expect(admin.canPaste).toBe(false);
    admin.showGroup(ReviewGroup.IEP);
    admin.candidates = [editor, principal];
    expect(admin.canPaste).toBe(false);
    admin.showKind(ReviewKind.IEP_MONTHLY);
    admin.candidates = [editor, principal];
    expect(admin.canPaste).toBe(false);
    admin.pastePhases();
    expect(admin.phases).toEqual([[], []]);
    admin.showGroup(ReviewGroup.GENERAL);
    expect(admin.kind).toBe(ReviewKind.CLASS_REPORT);
    admin.candidates = [editor, principal];
    expect(admin.canPaste).toBe(true);
    admin.pastePhases();
    expect(admin.phases).toEqual([[EDITOR], [PRINCIPAL]]);
    expect(admin.canSaveChain).toBe(true);
  });

  it("sets General and IEP apart: each its own reports, the class choice only for General, and no way over while something is unsaved", () => {
    const admin = adminWith();
    expect([admin.group, admin.kindOptions.map((row) => row.label), admin.hasClassScope]).toEqual([ReviewGroup.GENERAL, ["Monthly", "Mid Semester", "Semester"], true]);
    admin.setReviewers(0, [EDITOR]);
    admin.showKind(ReviewKind.CLASS_REPORT);
    admin.setReviewers(0, [EDITOR]);
    expect(admin.groupOptions.map((row) => row.disabled)).toEqual([false, true]);
    admin.showGroup(ReviewGroup.IEP);
    expect(admin.group).toBe(ReviewGroup.GENERAL);
    admin.showKind(ReviewKind.CLASS_REPORT);
    admin.classScope = ReviewScope.CLASS;
    admin.showGroup(ReviewGroup.IEP);
    expect([admin.group, admin.kindOptions.map((row) => row.label), admin.hasClassScope, admin.classScope]).toEqual([ReviewGroup.IEP, ["Plan IEP", "IEP Weekly", "IEP Monthly", "IEP Mid Semester", "IEP Semester"], false, ReviewScope.UNIT]);
  });

  it("marks a unit per group, and warns what waits, for which months, and what is still to set", () => {
    const phases = (...ids: string[]) => ids.map((id, position) => ({ position, name: null, reviewers: id ? [{ id, name: id }] : [] }));
    const done = (kind: ReviewKind) => ({ kind, phases: phases(EDITOR, PRINCIPAL), versions: [{ effective_from: null, phases: phases(EDITOR, PRINCIPAL) }], missing: null, waiting: [], classes: [] });
    const unit = (chains: object[]) => ({ id: UNIT, name: "Kindergarten", phases: [], scales: [], subject_scales: [], chains }) as unknown as GradeSetup["units"][number];
    const general = [ReviewKind.CLASS_REPORT, ReviewKind.CLASS_MID_SEMESTER, ReviewKind.CLASS_SEMESTER].map(done);
    const iep = { kind: ReviewKind.IEP_MONTHLY, phases: [], versions: [], missing: ReviewBlock.NO_PHASES, waiting: [], classes: [] };
    const badge = (row: ReturnType<typeof unit>, group: ReviewGroup) => reviewUnitGroups([row], group)[0]!.items[0]!.badge;
    const whole = unit([...general, iep]);
    expect([badge(whole, ReviewGroup.GENERAL), badge(whole, ReviewGroup.IEP)]).toEqual([undefined, "Not Complete"]);
    expect(chainWarnings(whole, ReviewGroup.GENERAL, ReviewKind.CLASS_REPORT)).toEqual([]);

    // The report shown is named too while it has no phases at all.
    expect(chainWarnings(whole, ReviewGroup.IEP, ReviewKind.IEP_MONTHLY)).toEqual(["Still to set in this unit: IEP Monthly."]);

    const later = { ...done(ReviewKind.CLASS_REPORT), versions: [{ effective_from: "2026-11", phases: phases(EDITOR, "") }], missing: ReviewBlock.NO_SIGN_OFF, waiting: [{ month: "2026-10", count: 1 }, { month: "2026-11", count: 2 }], classes: ["Class 1A"] };
    const short = unit([later, { ...general[1]!, missing: ReviewBlock.NO_PHASES }, general[2]!, iep]);
    const effect = "Teachers can keep writing. The reports go on by themselves once phases that cover these periods are saved.";
    expect(chainWarnings(short, ReviewGroup.GENERAL, ReviewKind.CLASS_REPORT)).toEqual([
      `2 reports reviewed and waiting for a sign-off (November 2026). ${effect}`,
      `1 report sent and waiting for review phases (October 2026). ${effect}`,
      "Own phases without a sign-off: Class 1A.",
      "Still to set in this unit: Mid Semester.",
    ]);
  });
});
