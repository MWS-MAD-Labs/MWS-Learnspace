import { describe, expect, it, vi } from "vitest";
import { LoadStatus } from "#lib/constants/academic.ts";
import { REVIEW_KIND_LABEL, ReviewKind } from "#lib/constants/class-narrative.ts";
import { LIMITS } from "#lib/constants/limits.ts";
import { confirm } from "#lib/stores/confirm.svelte.ts";
import { ReportSubjectsAdminState } from "#lib/stores/report-subjects-admin.svelte.ts";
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
const [EDITOR, PRINCIPAL] = ["6c000000-0000-4000-8000-000000000002", "6c000000-0000-4000-8000-000000000003"];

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
          { kind: ReviewKind.CLASS_REPORT, phases: [{ position: 0, name: null, reviewers: [{ id: EDITOR, name: "Editor" }] }] },
          { kind: ReviewKind.CLASS_PERIOD, phases: [] },
        ],
      },
    ],
  } as unknown as GradeSetup;
  admin.unitId = UNIT;
  return admin;
};

describe("the names of the review phases", () => {
  it("offers the monthly and the Mid and Semester chains apart", () => {
    expect([REVIEW_KIND_LABEL[ReviewKind.CLASS_REPORT], REVIEW_KIND_LABEL[ReviewKind.CLASS_PERIOD]]).toEqual(["Monthly Report", "Mid & Semester Report"]);
  });

  it("keeps a name with its phase, counts it as a change, and sends it trimmed", async () => {
    const admin = adminWith();
    admin.showKind(ReviewKind.CLASS_PERIOD);
    expect([admin.phases, admin.names, admin.chainDirty]).toEqual([[], [], false]);
    admin.addPhase();
    admin.setReviewers(0, [EDITOR]);
    admin.addPhase();
    admin.setReviewers(1, [PRINCIPAL]);
    admin.setName(1, "  Principal Sign-off ");
    admin.setName(0, "x".repeat(LIMITS.REVIEW_PHASE_NAME_MAX + 5));
    expect(admin.names[0]).toHaveLength(LIMITS.REVIEW_PHASE_NAME_MAX);
    admin.setName(0, "");
    admin.movePhase(1, -1);
    expect([admin.phases, admin.names]).toEqual([[[PRINCIPAL], [EDITOR]], ["  Principal Sign-off ", ""]]);
    admin.movePhase(0, 1);
    admin.removePhase(1);
    admin.addPhase();
    admin.setReviewers(1, [PRINCIPAL]);
    admin.setName(1, "  Principal Sign-off ");
    expect(admin.canSaveChain).toBe(true);
    vi.spyOn(confirm, "ask").mockResolvedValue(true);
    await admin.saveChain();
    expect(saveCall).toHaveBeenCalledWith(UNIT, ReviewKind.CLASS_PERIOD, [
      { name: "", reviewer_ids: [EDITOR] },
      { name: "  Principal Sign-off ", reviewer_ids: [PRINCIPAL] },
    ]);
  });

  it("is not a change when only spaces are added to a name", () => {
    const admin = adminWith();
    admin.showKind(ReviewKind.CLASS_REPORT);
    expect(admin.names).toEqual([""]);
    admin.setName(0, "   ");
    expect(admin.chainDirty).toBe(false);
    admin.setName(0, "Editor Review");
    expect(admin.chainDirty).toBe(true);
  });
});
