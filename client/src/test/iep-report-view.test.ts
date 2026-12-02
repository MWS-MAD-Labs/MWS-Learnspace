import { cleanup, render, screen } from "@testing-library/svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { iepReportGuardianPreviewPath, iepReportPath } from "#lib/constants/api.ts";
import { IepDeliveryText } from "#lib/constants/copy.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { iepProgramViewRoute, iepReportViewRoute } from "#lib/constants/routes.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";
import { IEP_STUDENT_ID } from "./iep-fixtures.ts";
import { REPORT_ID, report, reportSnapshot } from "./iep-report-fixtures.ts";

const { goto, pageState } = vi.hoisted(() => ({ goto: vi.fn(), pageState: { url: new URL("http://app.test/view") } }));
vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto, afterNavigate: () => undefined }));
vi.mock("$app/state", () => ({ page: { params: { id: "5d2c0000-0000-4000-8000-000000000001", reportId: "c4d10000-0000-4000-8000-000000000001" }, get url() { return pageState.url; } } }));

const { default: ViewPage } = await import("../routes/(app)/iep/students/[id]/reports/[reportId]/view/+page.svelte");
const { default: Harness } = await import("./harness/IepStudentContextHarness.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");

const preview = {
  student: { id: "5d2c0000-0000-4000-8000-000000000001", full_name: "Alya Putri" },
  report_type: "WEEKLY",
  period_start: "2026-09-14",
  period_end: "2026-09-20",
  published_at: "2026-09-21T03:00:00.000Z",
  class_label: "Grade 1 Class a",
  se_teachers: ["Bu Sari"],
  snapshot: reportSnapshot(),
};

const show = () => {
  session.user = validMe({ permissions: [Permission.USE, Permission.IEP_READ] });
  mockApi({ [iepReportPath(REPORT_ID)]: [ok(report())], [iepReportGuardianPreviewPath(REPORT_ID)]: [ok(preview)] });
  render(Harness, { component: ViewPage });
};

beforeEach(() => {
  vi.useRealTimers();
  goto.mockReset();
});
afterEach(() => {
  session.user = null;
  pageState.url = new URL("http://app.test/view");
  cleanup();
});

describe("where a report is looked at", () => {
  it("names the page of view, one for everyone", () => {
    expect(iepReportViewRoute(IEP_STUDENT_ID, REPORT_ID)).toBe(`/iep/students/${IEP_STUDENT_ID}/reports/${REPORT_ID}/view`);
    expect(iepProgramViewRoute(IEP_STUDENT_ID)).toBe(`/iep/students/${IEP_STUDENT_ID}/program/view`);
  });

  it("shows what the guardians read, with no toggle between two looks", async () => {
    show();

    expect(await screen.findByText("Greeted two classmates with a prompt")).toBeInTheDocument();
    expect(screen.getByText(IepDeliveryText.PREVIEW_NOTE)).toBeInTheDocument();
    expect(screen.queryByRole("radio")).toBeNull();
  });
});
