import { cleanup, render, screen } from "@testing-library/svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import { iepReportPath } from "#lib/constants/api.ts";
import { IepReportText } from "#lib/constants/copy.ts";
import { IepReportType } from "#lib/constants/iep.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";
import { IEP_STUDENT_ID } from "./iep-fixtures.ts";
import { REPORT_ID, report } from "./iep-report-fixtures.ts";

const { goto } = vi.hoisted(() => ({ goto: vi.fn() }));
vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto, afterNavigate: () => undefined }));
vi.mock("$app/state", () => ({ page: { params: { id: "5d2c0000-0000-4000-8000-000000000001", reportId: "c4d10000-0000-4000-8000-000000000001" }, url: new URL("http://app.test/x") } }));

const { default: Redirect } = await import("../routes/(app)/iep/students/[id]/reports/[reportId]/+page.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");

const open = (data: ReturnType<typeof ok> | { status: number; body: unknown }) => {
  session.user = validMe({ permissions: [Permission.USE, Permission.IEP_READ] });
  mockApi({ [iepReportPath(REPORT_ID)]: [data as ReturnType<typeof ok>] });
  render(Redirect);
};

afterEach(() => {
  session.user = null;
  goto.mockClear();
  cleanup();
});

describe("an old address of a report", () => {
  it("goes to the page where the report is told: the week, the month, or the IEP of the semester", async () => {
    open(ok(report({ report_type: IepReportType.WEEKLY, period_start: "2026-09-14" })));
    await vi.waitFor(() => expect(goto).toHaveBeenCalledWith(`/iep/students/${IEP_STUDENT_ID}/weekly?week=2026-09-14`, { replaceState: true }));
    cleanup();
    goto.mockClear();

    open(ok(report({ report_type: IepReportType.MONTHLY, period_start: "2026-11-01" })));
    await vi.waitFor(() => expect(goto).toHaveBeenCalledWith(`/iep/students/${IEP_STUDENT_ID}/monthly?week=2026-11-01`, { replaceState: true }));
    cleanup();
    goto.mockClear();

    open(ok(report({ report_type: IepReportType.SEMESTER, period_start: "2026-07-13" })));
    await vi.waitFor(() => expect(goto).toHaveBeenCalledWith(`/iep/students/${IEP_STUDENT_ID}/program#report-${REPORT_ID}`, { replaceState: true }));
  });

  it("says the report cannot be opened for one that is not there, and goes nowhere", async () => {
    open({ status: 404, body: { errors: "Report not found" } });

    expect(await screen.findByText(IepReportText.FAILED_TITLE)).toBeInTheDocument();
    expect(goto).not.toHaveBeenCalled();
  });

  it("sends someone with no part in the IEP home", async () => {
    session.user = validMe({ permissions: [Permission.USE] });
    mockApi({});
    render(Redirect);

    await vi.waitFor(() => expect(goto).toHaveBeenCalledWith("/", { replaceState: true }));
  });
});
