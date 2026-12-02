import { cleanup, render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { guardianMidAcknowledgePath, guardianMidReportPath, guardianMidReportPdfPath, guardianMidReportPhotoPath, GuardianApiPath } from "#lib/constants/api.ts";
import { midSheet } from "./mid-sheet-fixtures.ts";
import { GuardianSessionStatus } from "#lib/constants/guardian.ts";
import { PeriodKind } from "#lib/constants/class-report.ts";
import { guardianListItems } from "#lib/utils/guardian.ts";
import { mockApi, ok } from "./academic-fixtures.ts";

const { goto, pageState, download } = vi.hoisted(() => ({ goto: vi.fn(), download: vi.fn(), pageState: { params: {} as Record<string, string>, url: new URL("http://app.test/guardian") } }));
vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto }));
vi.mock("$app/state", () => ({ page: pageState }));
vi.mock("#lib/utils/download.ts", () => ({ downloadFromUrl: download }));

const { default: ListPage } = await import("../routes/guardian/+page.svelte");
const { default: MidPage } = await import("../routes/guardian/mid-semester/[id]/+page.svelte");
const { default: SemesterPage } = await import("../routes/guardian/semester/[id]/+page.svelte");
const { guardianSession } = await import("#lib/stores/guardian-session.svelte.ts");

const ANA = "11111111-1111-4111-8111-111111111111";
const MID = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const GUARDIAN = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

const midItem = (acknowledged_at: string | null = null) => ({ id: MID, student: { id: ANA, full_name: "Ana Lestari" }, month: "2026-07", semester_name: "Semester 1", class_name: "Grade 1 Alpha", published_at: "2026-12-01T03:00:00.000Z", acknowledged_at });
const detail = (acknowledged_at: string | null = null, isCurrent = true) => ({ ...midItem(acknowledged_at), is_current: isCurrent, report: midSheet() });

describe("the Mid Semester report of the class in the portal of a guardian", () => {
  beforeEach(() => {
    guardianSession.signedIn({ email: "mom@parents.example.com", children: [{ guardian_id: GUARDIAN, student_id: ANA, student_name: "Ana", relationship: "MOTHER" }] });
    pageState.params = {};
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    guardianSession.status = GuardianSessionStatus.LOADING;
  });

  it("is listed with the semester as its period, and opens its own page", async () => {
    mockApi({ [GuardianApiPath.REPORTS]: [ok({ items: [] })], [GuardianApiPath.MONTHLY_REPORTS]: [ok({ items: [] })], [GuardianApiPath.MID_REPORTS]: [ok({ items: [midItem()] })] });
    render(ListPage);

    expect(await screen.findByText("Mid Semester Report")).toBeInTheDocument();
    expect(screen.getByText("Semester 1")).toBeInTheDocument();
    expect(screen.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual([`/guardian/mid-semester/${MID}`]);
  });

  it("shows the PDF of the school in the page, keeps it with Download, and says it was read", async () => {
    pageState.params = { id: MID };
    const fetch = mockApi({ [guardianMidReportPath(MID)]: [ok(detail())], [guardianMidAcknowledgePath(MID)]: [ok(detail("2026-12-02T03:00:00.000Z"))] });
    render(MidPage);

    expect(await screen.findByRole("region", { name: "Student Profile" })).toBeInTheDocument();
    expect(screen.getByAltText("Ana Lestari")).toHaveAttribute("src", guardianMidReportPhotoPath(MID, "f0000000-0000-4000-8000-000000000001"));
    expect(screen.queryByTitle("Mid Semester Report")).toBeNull();
    // The PDF is printed from the file, so the page offers no Print.
    expect(screen.queryByRole("button", { name: "Print" })).toBeNull();

    await userEvent.click(screen.getByRole("button", { name: "Download PDF" }));
    expect(download).toHaveBeenCalledWith(guardianMidReportPdfPath(MID));
    await userEvent.click(screen.getByRole("button", { name: "Mark as Read" }));
    expect(await screen.findByText(/You read this on/)).toBeInTheDocument();
    expect((fetch.mock.calls as unknown as [unknown, RequestInit | undefined][]).some(([url, init]) => String(url).endsWith(guardianMidAcknowledgePath(MID)) && init?.method === "POST")).toBe(true);
  });

  it("lists the Semester report beside the Mid Semester one, and opens it by its own address with its own title", async () => {
    mockApi({
      [GuardianApiPath.REPORTS]: [ok({ items: [] })],
      [GuardianApiPath.MONTHLY_REPORTS]: [ok({ items: [] })],
      [GuardianApiPath.MID_REPORTS]: [ok({ items: [] })],
      [GuardianApiPath.SEMESTER_REPORTS]: [ok({ items: [midItem()] })],
    });
    render(ListPage);
    expect(await screen.findByText("Semester Report")).toBeInTheDocument();
    expect(screen.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual([`/guardian/semester/${MID}`]);
    cleanup();

    pageState.params = { id: MID };
    mockApi({ [guardianMidReportPath(MID, PeriodKind.SEMESTER)]: [ok(detail())] });
    render(SemesterPage);
    expect(await screen.findByRole("region", { name: "Student Profile" })).toBeInTheDocument();
    expect(guardianMidReportPdfPath(MID, PeriodKind.SEMESTER)).toBe(`/api/guardian/semester-reports/${MID}/pdf`);
  });

  it("says a report that was replaced was, and does not offer to mark it read", async () => {
    pageState.params = { id: MID };
    mockApi({ [guardianMidReportPath(MID)]: [ok(detail(null, false))] });
    render(MidPage);

    expect(await screen.findByRole("region", { name: "Student Profile" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(/newer/i);
    expect(screen.queryByRole("button", { name: "Mark as Read" })).toBeNull();
  });

  it("says it is not found for a report that is not the child's of this guardian", async () => {
    pageState.params = { id: MID };
    mockApi({ [guardianMidReportPath(MID)]: [{ status: 404, body: { errors: "Report not found" } }] });
    render(MidPage);

    expect(await screen.findByText(/not found|could not find|no longer/i)).toBeInTheDocument();
  });
});

describe("the list of a guardian made of the Mid Semester report too", () => {
  it("puts it in the one list with its title, semester and page", () => {
    const items = guardianListItems([], [], [midItem()]);
    expect(items.map((item) => [item.title, item.period, item.href])).toEqual([["Mid Semester Report", "Semester 1", `/guardian/mid-semester/${MID}`]]);
  });
});
