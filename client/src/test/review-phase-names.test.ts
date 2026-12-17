import { describe, expect, it, vi } from "vitest";
import { LoadStatus } from "#lib/constants/academic.ts";
import { REVIEW_KIND_LABEL, ReviewKind } from "#lib/constants/class-narrative.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { ReportSubjectsAdminState } from "#lib/stores/report-subjects-admin.svelte.ts";
import { reviewPhaseName } from "#lib/utils/class-narrative.ts";
import type { GradeSetup } from "#lib/validation/class-report.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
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
          { kind: ReviewKind.CLASS_REPORT, phases: [], versions: [] },
          { kind: ReviewKind.CLASS_MID_SEMESTER, phases: [{ position: 0, name: "Editor Review", reviewers: [{ id: EDITOR, name: "Editor" }] }, { position: 1, name: "Principal Sign-off", reviewers: [{ id: PRINCIPAL, name: "Principal" }] }], versions: [] },
          { kind: ReviewKind.CLASS_SEMESTER, phases: [], versions: [] },
        ],
      },
    ],
  } as unknown as GradeSetup;
  admin.unitId = UNIT;
  return admin;
};

describe("the review phases of the class reports", () => {
  it("offers a chain for each report: monthly, Mid Semester and Semester", () => {
    expect([ReviewKind.CLASS_REPORT, ReviewKind.CLASS_MID_SEMESTER, ReviewKind.CLASS_SEMESTER].map((kind) => REVIEW_KIND_LABEL[kind])).toEqual(["Monthly Report", "Mid Semester Report", "Semester Report"]);
  });

  it("names a phase by its place: the editor alone, the reviews counted, the last of a Mid Semester or Semester chain the sign-off", () => {
    const names = (kind: ReviewKind, count: number) => Array.from({ length: count }, (_, at) => reviewPhaseName(kind, at, count));
    expect(names(ReviewKind.CLASS_REPORT, 1)).toEqual(["Editor Review"]);
    expect(names(ReviewKind.CLASS_REPORT, 2)).toEqual(["Review 1", "Review 2"]);
    expect(names(ReviewKind.CLASS_MID_SEMESTER, 1)).toEqual(["Editor Review"]);
    expect(names(ReviewKind.CLASS_MID_SEMESTER, 2)).toEqual(["Editor Review", "Principal Sign-off"]);
    expect(names(ReviewKind.CLASS_SEMESTER, 3)).toEqual(["Review 1", "Review 2", "Principal Sign-off"]);
    expect(names(ReviewKind.IEP_MONTHLY, 2)).toEqual([null, null]);
  });

  it("names the phases in the editor as they are added, and saves the reviewers only", async () => {
    const admin = adminWith();
    admin.showKind(ReviewKind.CLASS_SEMESTER);
    admin.addPhase();
    expect(admin.phaseNameOf(0)).toBe("Editor Review");
    admin.addPhase();
    expect([admin.phaseNameOf(0), admin.phaseNameOf(1)]).toEqual(["Editor Review", "Principal Sign-off"]);
    admin.setReviewers(0, [EDITOR]);
    admin.setReviewers(1, [PRINCIPAL]);
    vi.spyOn(confirm, "ask").mockResolvedValue(true);
    await admin.saveChain();
    expect(saveCall).toHaveBeenCalledWith(UNIT, ReviewKind.CLASS_SEMESTER, [[EDITOR], [PRINCIPAL]], null);
  });

  it("offers each phase only who holds its permission, and holds Save while a picked reviewer does not fit", () => {
    const admin = adminWith();
    admin.showKind(ReviewKind.CLASS_SEMESTER);
    admin.candidates = [editor, principal, { id: OUTSIDER, name: "Vice", can_review: true, can_sign_off: false }];
    admin.addPhase();
    // Alone, the phase reviews: the principal, who only signs off, is not offered.
    expect(admin.optionsFor(0).map((row) => row.label)).toEqual(["Editor", "Vice"]);
    admin.setReviewers(0, [EDITOR]);
    admin.addPhase();
    expect(admin.optionsFor(1).map((row) => row.label)).toEqual(["Principal"]);
    admin.setReviewers(1, [PRINCIPAL]);
    expect([admin.roleProblem(0), admin.roleProblem(1), admin.canSaveChain]).toEqual([null, null, true]);
    // Moved, the editor lands on the sign-off: it says so and Save waits.
    admin.movePhase(0, 1);
    expect(admin.roleProblem(1)).toBe("Only the principal (report.approve) can sign off");
    expect(admin.roleProblem(0)).toBe("Only people who manage or review reports can review");
    expect(admin.canSaveChain).toBe(false);
  });

  it("copies the phases of one report and pastes them into another, keeping only who can sit in each phase there", () => {
    const admin = adminWith();
    admin.showKind(ReviewKind.CLASS_MID_SEMESTER);
    expect(admin.canPaste).toBe(false);
    admin.copyPhases();
    // Pasting the same phases back changes nothing.
    expect(admin.canPaste).toBe(false);
    admin.showKind(ReviewKind.CLASS_SEMESTER);
    admin.candidates = [editor, principal];
    expect(admin.canPaste).toBe(true);
    admin.pastePhases();
    expect(admin.phases).toEqual([[EDITOR], [PRINCIPAL]]);
    expect(admin.canSaveChain).toBe(true);
    // Into the monthly chain there is no sign-off: the principal is left out, and the phase asks for a reviewer.
    admin.phases = [];
    admin.showKind(ReviewKind.CLASS_REPORT);
    admin.candidates = [editor, principal];
    admin.pastePhases();
    expect(admin.phases).toEqual([[EDITOR], []]);
    expect(admin.canSaveChain).toBe(false);
  });
});
