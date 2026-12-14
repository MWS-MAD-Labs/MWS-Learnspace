import { cleanup, render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { guardianMonthlyAcknowledgePath, guardianMonthlyPhotoPath, guardianMonthlyReportPath, guardianMonthlyReportPdfPath, GuardianApiPath } from "#lib/constants/api.ts";
import { GuardianSessionStatus } from "#lib/constants/guardian.ts";
import { guardianListItems } from "#lib/utils/guardian.ts";
import { mockApi, ok } from "./academic-fixtures.ts";

const { goto, pageState, download } = vi.hoisted(() => ({ goto: vi.fn(), download: vi.fn(), pageState: { params: {} as Record<string, string>, url: new URL("http://app.test/guardian") } }));
vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto }));
vi.mock("$app/state", () => ({ page: pageState }));
vi.mock("#lib/utils/download.ts", () => ({ downloadFromUrl: download }));

const { default: ListPage } = await import("../routes/guardian/+page.svelte");
const { default: MonthlyPage } = await import("../routes/guardian/monthly/[id]/+page.svelte");
const { guardianSession } = await import("#lib/stores/guardian-session.svelte.ts");

const ANA = "11111111-1111-4111-8111-111111111111";
const MONTHLY = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const IEP = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const MATH = "5a000000-0000-4000-8000-000000000001";
const OBJECTIVE = "0b000000-0000-4000-8000-000000000001";
const GUARDIAN = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

const monthlyItem = (acknowledged_at: string | null = null) => ({ id: MONTHLY, student: { id: ANA, full_name: "Ana Lestari" }, month: "2026-11", class_name: "Grade 1 Alpha", published_at: "2026-11-30T03:00:00.000Z", acknowledged_at });
const iepItem = { id: IEP, student: { id: ANA, full_name: "Ana Lestari" }, report_type: "WEEKLY", period_start: "2026-09-14", period_end: "2026-09-20", published_at: "2026-09-21T03:00:00.000Z", acknowledged_at: null };
const sheet = {
  student: { id: ANA, full_name: "Ana Lestari", nick_name: "Ana", gender: "FEMALE" },
  class: { id: "7c1e0000-0000-4000-8000-000000000001", name: "Grade 1 Alpha" },
  month: "2026-11",
  status: "APPROVED",
  subjects: [{ subject: { id: MATH, name: "Mathematics" }, scale: "EXPLORING", focus: "Circles and volume.", objectives: [{ id: OBJECTIVE, text: "Identify parts of a circle" }], highlight: "Good with circles.", levels: { [OBJECTIVE]: 3 } }],
  areas_of_growth: "Reads more.",
  goals_next_month: "Goals.",
  classroom_support: "Support.",
  parental_support: "Home.",
  closing: "Your progress is clear, Ana!",
  photos: [],
};
const detail = (acknowledged_at: string | null = null, isCurrent = true) => ({ ...monthlyItem(acknowledged_at), is_current: isCurrent, report: sheet });

describe("the monthly report of the class in the portal of a guardian", () => {
  beforeEach(() => {
    guardianSession.signedIn({ email: "mom@parents.example.com", children: [{ guardian_id: GUARDIAN, student_id: ANA, student_name: "Ana", relationship: "MOTHER" }] });
    pageState.params = {};
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    guardianSession.status = GuardianSessionStatus.LOADING;
  });

  it("lists it beside the reports of the IEP, newest first, each opening its own page", async () => {
    mockApi({ [GuardianApiPath.REPORTS]: [ok({ items: [iepItem] })], [GuardianApiPath.MONTHLY_REPORTS]: [ok({ items: [monthlyItem()] })] });
    render(ListPage);

    const links = await screen.findAllByRole("link");
    await screen.findByText("Class Monthly Report");
    expect(screen.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual([`/guardian/monthly/${MONTHLY}`, `/guardian/reports/${IEP}`]);
    expect(links.length).toBeGreaterThan(0);
    expect(screen.getByText("November 2026")).toBeInTheDocument();
  });

  it("shows the reports of the IEP even when the monthly reports do not come", async () => {
    mockApi({ [GuardianApiPath.REPORTS]: [ok({ items: [iepItem] })] });
    render(ListPage);

    expect(await screen.findByText("Weekly Report")).toBeInTheDocument();
    expect(screen.queryByText("Class Monthly Report")).toBeNull();
  });

  it("opens the sheet of the school with the Kop once, the PDF of the same copy, and says it was read", async () => {
    pageState.params = { id: MONTHLY };
    const fetch = mockApi({ [guardianMonthlyReportPath(MONTHLY)]: [ok(detail())], [guardianMonthlyAcknowledgePath(MONTHLY)]: [ok(detail("2026-12-01T03:00:00.000Z"))] });
    render(MonthlyPage);

    expect(await screen.findByRole("heading", { name: "Ana Lestari" })).toBeInTheDocument();
    expect(screen.getByText("Circles and volume.", { exact: false })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: /^Monthly Report \| / })).toBeInTheDocument();
    expect(screen.queryByText(/Draft/)).toBeNull();
    expect(screen.queryByText("Preview · This is what the family sees")).toBeNull();
    // Download PDF above the Kop, Mark as Read once, after the report.
    const pdf = screen.getByRole("button", { name: "Download PDF" });
    const mark = screen.getByRole("button", { name: "Mark as Read" });
    const kop = screen.getByRole("heading", { level: 1 });
    expect(pdf.compareDocumentPosition(kop) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(kop.compareDocumentPosition(mark) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    await userEvent.click(screen.getByRole("button", { name: "Download PDF" }));
    expect(download).toHaveBeenCalledWith(guardianMonthlyReportPdfPath(MONTHLY));
    await userEvent.click(mark);
    expect(await screen.findByText(/You read this on/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Mark as Read" })).toBeNull();
    expect((fetch.mock.calls as unknown as [unknown, RequestInit | undefined][]).some(([url, init]) => String(url).endsWith(guardianMonthlyAcknowledgePath(MONTHLY)) && init?.method === "POST")).toBe(true);
  });

  it("shows the photos of the report read from the portal, never from the path of the staff", async () => {
    pageState.params = { id: MONTHLY };
    const photoId = "b1000000-0000-4000-8000-000000000001";
    mockApi({ [guardianMonthlyReportPath(MONTHLY)]: [ok({ ...detail(), report: { ...sheet, photos: [{ id: photoId, name: "a.jpg", is_main: true }] } })] });
    render(MonthlyPage);

    expect(await screen.findByRole("heading", { name: "Highlights of This Month" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "a.jpg" })).toHaveAttribute("src", guardianMonthlyPhotoPath(MONTHLY, photoId));
  });

  it("says a report that was replaced was, and does not offer to mark it read", async () => {
    pageState.params = { id: MONTHLY };
    mockApi({ [guardianMonthlyReportPath(MONTHLY)]: [ok(detail(null, false))] });
    render(MonthlyPage);

    expect(await screen.findByRole("heading", { name: "Ana Lestari" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(/newer/i);
    expect(screen.queryByRole("button", { name: "Mark as Read" })).toBeNull();
  });

  it("says it is not found for a report that is not the child's of this guardian", async () => {
    pageState.params = { id: MONTHLY };
    mockApi({ [guardianMonthlyReportPath(MONTHLY)]: [{ status: 404, body: { errors: "Report not found" } }] });
    render(MonthlyPage);

    expect(await screen.findByText(/not found|could not find|no longer/i)).toBeInTheDocument();
  });
});

describe("the list of a guardian made of both kinds of report", () => {
  it("is one list, newest first, each with its title, period and page", () => {
    const items = guardianListItems([iepItem] as never, [monthlyItem()]);
    expect(items.map((item) => [item.title, item.period, item.href])).toEqual([
      ["Class Monthly Report", "November 2026", `/guardian/monthly/${MONTHLY}`],
      ["Weekly Report", "14 Sept to 20 Sept 2026", `/guardian/reports/${IEP}`],
    ]);
  });
});
