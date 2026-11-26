import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { iepReportPath, iepReportPublicationsPath, iepStudentReportsPath } from "#lib/constants/api.ts";
import { IepPlanStatus, IepReportStatus, IepReportType } from "#lib/constants/iep.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { IEP_STUDENT_ID, iepDesign, iepPlanInfo } from "./iep-fixtures.ts";
import { report, reportItem } from "./iep-report-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));

const { goto } = vi.hoisted(() => ({ goto: vi.fn() }));
vi.mock("$app/navigation", () => ({ goto, afterNavigate: () => undefined }));
vi.mock("$app/state", () => ({ page: { params: { id: "5d2c0000-0000-4000-8000-000000000001" }, url: new URL("http://app.test/iep") } }));

const { default: Harness } = await import("./harness/IepStudentReadyHarness.svelte");
const { default: SemesterReports } = await import("./harness/IepSemesterReportsHarness.svelte");

const LIST = iepStudentReportsPath(IEP_STUDENT_ID, { size: "100" });
const page = (items: ReturnType<typeof reportItem>[]) => ({ items, paging: { page: 1, size: 100, total: items.length, total_pages: 1 } });

afterEach(() => vi.unstubAllGlobals());

const show = () => render(Harness, { component: SemesterReports as never, design: iepDesign({ plan: iepPlanInfo(), plan_status: IepPlanStatus.READY }), plans: [] });

describe("the reports of the semester on the page of the semester", () => {
  it("lists the Mid Semester and Semester reports, oldest first, each as a panel with its own decision, trail and delivery, and leaves the months and weeks out", async () => {
    const mid = reportItem({ id: "c4d10000-0000-4000-8000-0000000000c1", plan_id: null, report_type: IepReportType.MID_SEMESTER, period_start: "2026-07-13", period_end: "2026-09-30", status: IepReportStatus.COORDINATOR_REVIEW });
    const semester = reportItem({ id: "c4d10000-0000-4000-8000-0000000000c2", plan_id: null, report_type: IepReportType.SEMESTER, period_start: "2026-07-13", period_end: "2026-12-19", status: IepReportStatus.APPROVED });
    const month = reportItem({ id: "c4d10000-0000-4000-8000-0000000000c3", plan_id: null, report_type: IepReportType.MONTHLY, period_start: "2026-09-01", period_end: "2026-09-30" });
    mockApi({
      [LIST]: [ok(page([semester, month, mid]))],
      [iepReportPath(mid.id)]: [ok(report({ id: mid.id, report_type: IepReportType.MID_SEMESTER, status: IepReportStatus.COORDINATOR_REVIEW, can_review: true }))],
      [iepReportPath(semester.id)]: [ok(report({ id: semester.id, report_type: IepReportType.SEMESTER, status: IepReportStatus.APPROVED, can_review: false }))],
      [iepReportPublicationsPath(mid.id)]: [ok({ items: [] })],
      [iepReportPublicationsPath(semester.id)]: [ok({ items: [] })],
    });
    show();

    const midPanel = within(await screen.findByRole("article", { name: /^Mid Semester/ }));
    expect(screen.getAllByRole("article").map((article) => article.getAttribute("id"))).toEqual([`report-${mid.id}`, `report-${semester.id}`]);
    // The report of a semester has two ways to look: the IEP of the semester and the progress report, in place of the one View of a week.
    expect(await midPanel.findByRole("button", { name: "IEP Semester" })).toBeInTheDocument();
    expect(midPanel.getByRole("button", { name: "Progress Report" })).toBeInTheDocument();
    expect(midPanel.queryByRole("button", { name: "View" })).toBeNull();
    expect(await midPanel.findByRole("button", { name: "Approve" })).toBeInTheDocument();
    const semesterPanel = within(screen.getByRole("article", { name: /^Semester/ }));
    expect(await semesterPanel.findByRole("button", { name: "IEP Semester" })).toBeInTheDocument();
    expect(semesterPanel.getByRole("button", { name: "Progress Report" })).toBeInTheDocument();
    expect(semesterPanel.queryByRole("button", { name: "Approve" })).toBeNull();

    // IEP Semester opens the sheet of the IEP, and Progress Report opens the page of view of that report.
    await userEvent.click(semesterPanel.getByRole("button", { name: "IEP Semester" }));
    expect(goto).toHaveBeenLastCalledWith("/iep/students/x/program/view?program=p");
    await userEvent.click(semesterPanel.getByRole("button", { name: "Progress Report" }));
    expect(goto).toHaveBeenLastCalledWith(`/iep/students/${IEP_STUDENT_ID}/reports/${semester.id}/view`);
    expect(screen.queryByRole("link", { name: "Open Report" })).toBeNull();
  });

  it("says when the reports of the semester are not made yet", async () => {
    mockApi({ [LIST]: [ok(page([]))] });
    show();

    expect(await screen.findByText("The reports of the semester are made once the weekly reports are approved.")).toBeInTheDocument();
  });
});
