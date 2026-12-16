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
          { kind: ReviewKind.CLASS_REPORT, phases: [] },
          { kind: ReviewKind.CLASS_MID_SEMESTER, phases: [{ position: 0, name: "Editor Review", reviewers: [{ id: EDITOR, name: "Editor" }] }, { position: 1, name: "Principal Sign-off", reviewers: [{ id: PRINCIPAL, name: "Principal" }] }] },
          { kind: ReviewKind.CLASS_SEMESTER, phases: [] },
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
    expect(saveCall).toHaveBeenCalledWith(UNIT, ReviewKind.CLASS_SEMESTER, [[EDITOR], [PRINCIPAL]]);
  });

  it("copies the phases of one report and pastes them into another, keeping only who can review there", () => {
    const admin = adminWith();
    admin.showKind(ReviewKind.CLASS_MID_SEMESTER);
    expect(admin.canPaste).toBe(false);
    admin.copyPhases();
    // Pasting the same phases back changes nothing.
    expect(admin.canPaste).toBe(false);
    admin.showKind(ReviewKind.CLASS_SEMESTER);
    admin.candidates = [{ id: EDITOR, name: "Editor" }];
    expect(admin.canPaste).toBe(true);
    admin.pastePhases();
    expect(admin.phases).toEqual([[EDITOR], []]);
    expect(admin.chainDirty).toBe(true);
    // A phase left without a reviewer asks for one before it can be saved.
    expect(admin.canSaveChain).toBe(false);
    admin.candidates = [{ id: EDITOR, name: "Editor" }, { id: OUTSIDER, name: "Outsider" }];
    admin.setReviewers(1, [OUTSIDER]);
    expect(admin.canSaveChain).toBe(true);
  });
});
