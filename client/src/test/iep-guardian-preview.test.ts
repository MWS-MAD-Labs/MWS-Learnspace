import { cleanup, render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { iepReportGuardianPreviewPath, iepReportGuardianPreviewPdfPath, iepReportPath } from "#lib/constants/api.ts";
import { IepDeliveryState, IepReportStatus } from "#lib/constants/iep.ts";
import { GuardianPrintText, IepDeliveryText, IepViewText } from "#lib/constants/copy.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";
import { REPORT_ID, report, reportSnapshot } from "./iep-report-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
const { goto } = vi.hoisted(() => ({ goto: vi.fn() }));
vi.mock("$app/navigation", () => ({ goto, afterNavigate: () => undefined }));
vi.mock("$app/state", () => ({ page: { params: { id: "5d2c0000-0000-4000-8000-000000000001", reportId: "c4d10000-0000-4000-8000-000000000001" }, url: new URL("http://app.test/x?as=guardian") } }));

const { default: PreviewPage } = await import("../routes/(app)/iep/students/[id]/reports/[reportId]/view/+page.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");
const { default: Harness } = await import("./harness/IepStudentContextHarness.svelte");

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

beforeEach(() => vi.useRealTimers());
afterEach(() => {
  session.user = null;
  cleanup();
});

describe("/iep/students/[id]/reports/[reportId]/view?as=guardian", () => {
  it("shows the sheet guardians get, as a page, with Download PDF to the staff address and nothing to mark as read", async () => {
    session.user = validMe({ permissions: [Permission.USE, Permission.IEP_READ] });
    mockApi({ [iepReportGuardianPreviewPath(REPORT_ID)]: [ok(preview)], [iepReportPath(REPORT_ID)]: [ok(report())] });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    render(Harness, { component: PreviewPage });

    expect(await screen.findByText("Greeted two classmates with a prompt")).toBeInTheDocument();
    expect(screen.getByText("Math was heavy this week")).toBeInTheDocument();
    expect(screen.getByText(IepDeliveryText.PREVIEW_NOTE)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: IepDeliveryText.BACK }).getAttribute("href")).toBe(`/iep/students/5d2c0000-0000-4000-8000-000000000001/weekly?week=2026-09-14`);
    expect(screen.queryByRole("button", { name: /Mark as Read/i })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: GuardianPrintText.DOWNLOAD_PDF }));
    expect((click.mock.contexts[0] as HTMLAnchorElement).getAttribute("href")).toBe(iepReportGuardianPreviewPdfPath(REPORT_ID));
    click.mockRestore();
  });

  const delivery = { state: IepDeliveryState.SCHEDULED, send_on: "2026-09-30", sent_at: null, guardian_count: 2, acknowledged_count: 0, note: null, can_manage: true };

  it("holds beside the sheet where it stands on the way to the guardians and the way to send it, without the way back to the preview", async () => {
    session.user = validMe({ permissions: [Permission.USE, Permission.IEP_READ, Permission.IEP_MANAGE] });
    mockApi({ [iepReportGuardianPreviewPath(REPORT_ID)]: [ok(preview)], [iepReportPath(REPORT_ID)]: [ok(report({ status: IepReportStatus.APPROVED, can_publish: true, delivery }))] });
    render(Harness, { component: PreviewPage });

    const side = within(await screen.findByRole("complementary", { name: IepDeliveryText.TITLE }));
    expect(await side.findByRole("list", { name: IepDeliveryText.TRACK_CAPTION })).toBeInTheDocument();
    expect(side.getByRole("button", { name: IepDeliveryText.SEND_NOW })).toBeInTheDocument();
    expect(side.queryByRole("button", { name: IepViewText.VIEW })).toBeNull();
    expect(screen.getByRole("heading", { level: 1, name: "Weekly Report" })).toBeInTheDocument();
    expect(screen.getAllByText("Alya Putri").length).toBeGreaterThan(0);
  });

  it("offers a reader the sheet and the way it goes, with nothing to press to send it", async () => {
    session.user = validMe({ permissions: [Permission.USE, Permission.IEP_READ] });
    mockApi({ [iepReportGuardianPreviewPath(REPORT_ID)]: [ok(preview)], [iepReportPath(REPORT_ID)]: [ok(report({ status: IepReportStatus.APPROVED, can_publish: false, delivery: { ...delivery, can_manage: false } }))] });
    render(Harness, { component: PreviewPage });

    const side = within(await screen.findByRole("complementary", { name: IepDeliveryText.TITLE }));
    expect(await side.findByRole("list", { name: IepDeliveryText.TRACK_CAPTION })).toBeInTheDocument();
    expect(side.queryByRole("button")).toBeNull();
  });

  it("sends a user who may not read the IEP away", async () => {
    session.user = validMe({ permissions: [Permission.USE] });
    mockApi({});
    render(Harness, { component: PreviewPage });

    await vi.waitFor(() => expect(goto).toHaveBeenCalled());
    expect(screen.queryByText("Greeted two classmates with a prompt")).toBeNull();
  });
});
