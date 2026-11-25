import { cleanup, render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { iepReportGuardianPreviewPath, iepReportGuardianPreviewPdfPath } from "#lib/constants/api.ts";
import { GuardianPrintText, IepDeliveryText } from "#lib/constants/copy.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";
import { REPORT_ID } from "./iep-report-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
const { goto } = vi.hoisted(() => ({ goto: vi.fn() }));
vi.mock("$app/navigation", () => ({ goto, afterNavigate: () => undefined }));
vi.mock("$app/state", () => ({ page: { params: { id: "5d2c0000-0000-4000-8000-000000000001", reportId: "c4d10000-0000-4000-8000-000000000001" }, url: new URL("http://app.test/x") } }));

const { default: PreviewPage } = await import("../routes/(app)/iep/students/[id]/reports/[reportId]/guardian/+page.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");
const { default: Harness } = await import("./harness/IepStudentContextHarness.svelte");

const preview = {
  student: { id: "5d2c0000-0000-4000-8000-000000000001", full_name: "Alya Putri" },
  report_type: "WEEKLY",
  period_start: "2026-09-14",
  period_end: "2026-09-20",
  published_at: "2026-09-21T03:00:00.000Z",
  goals: [{ goal_id: "7b3f0000-0000-4000-8000-000000000001", goal_text: "Greets a classmate by name", status: "ACTIVE", weeks_of_evidence: 1, progress: "Greeted two classmates" }],
  strengths: "Warm and eager",
  challenges: "A reminder at the door",
  home_school_points: ["Practise names at dinner"],
  weeks_expected: 1,
  weeks_written: 1,
};

beforeEach(() => vi.useRealTimers());
afterEach(() => {
  session.user = null;
  cleanup();
});

describe("/iep/students/[id]/reports/[reportId]/guardian", () => {
  it("shows the sheet guardians get, as a page, with Download PDF to the staff address and nothing to mark as read", async () => {
    session.user = validMe({ permissions: [Permission.USE, Permission.IEP_READ] });
    mockApi({ [iepReportGuardianPreviewPath(REPORT_ID)]: [ok(preview)] });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    render(Harness, { component: PreviewPage });

    expect(await screen.findByText("Greeted two classmates")).toBeInTheDocument();
    expect(screen.getByText(IepDeliveryText.PREVIEW_NOTE)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: IepDeliveryText.BACK }).getAttribute("href")).toBe(`/iep/students/5d2c0000-0000-4000-8000-000000000001/reports/${REPORT_ID}`);
    expect(screen.queryByRole("button", { name: /Mark as Read/i })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: GuardianPrintText.DOWNLOAD_PDF }));
    expect((click.mock.contexts[0] as HTMLAnchorElement).getAttribute("href")).toBe(iepReportGuardianPreviewPdfPath(REPORT_ID));
    click.mockRestore();
  });

  it("sends a user who may not read the IEP away", async () => {
    session.user = validMe({ permissions: [Permission.USE] });
    mockApi({});
    render(Harness, { component: PreviewPage });

    await vi.waitFor(() => expect(goto).toHaveBeenCalled());
    expect(screen.queryByText("Greeted two classmates")).toBeNull();
  });
});
