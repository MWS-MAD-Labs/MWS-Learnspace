import { render, screen, within } from "@testing-library/svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import { iepStudentReportsPath } from "#lib/constants/api.ts";
import { IepReportType } from "#lib/constants/iep.ts";
import { mockApi, ok } from "./academic-fixtures.ts";
import { IEP_STUDENT_ID } from "./iep-fixtures.ts";
import { reportItem } from "./iep-report-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));

const { default: SemesterReports } = await import("#lib/components/iep/IepSemesterReports.svelte");

const LIST = iepStudentReportsPath(IEP_STUDENT_ID, { size: "100" });
const page = (items: ReturnType<typeof reportItem>[]) => ({ items, paging: { page: 1, size: 100, total: items.length, total_pages: 1 } });

afterEach(() => vi.unstubAllGlobals());

describe("the reports of the semester on the page of the semester", () => {
  it("lists the Mid Semester and Semester reports, oldest first, each with where it stands and the way to it, and leaves the months and weeks out", async () => {
    const mid = reportItem({ id: "c4d10000-0000-4000-8000-0000000000c1", plan_id: null, report_type: IepReportType.MID_SEMESTER, period_start: "2026-07-13", period_end: "2026-09-30" });
    const semester = reportItem({ id: "c4d10000-0000-4000-8000-0000000000c2", plan_id: null, report_type: IepReportType.SEMESTER, period_start: "2026-07-13", period_end: "2026-12-19" });
    const month = reportItem({ id: "c4d10000-0000-4000-8000-0000000000c3", plan_id: null, report_type: IepReportType.MONTHLY, period_start: "2026-09-01", period_end: "2026-09-30" });
    mockApi({ [LIST]: [ok(page([semester, month, mid]))] });
    render(SemesterReports, { studentId: IEP_STUDENT_ID });

    const list = within(await screen.findByRole("region", { name: "Semester Reports" }));
    const rows = list.getAllByRole("listitem");
    expect(rows.map((row) => row.querySelector(".name")?.textContent)).toEqual(["Mid Semester", "Semester"]);
    expect(within(rows[0]!).getByRole("link", { name: "Open Report" })).toHaveAttribute("href", `/iep/students/${IEP_STUDENT_ID}/reports/${mid.id}`);
  });

  it("says when the reports of the semester are not made yet", async () => {
    mockApi({ [LIST]: [ok(page([]))] });
    render(SemesterReports, { studentId: IEP_STUDENT_ID });

    expect(await screen.findByText("The reports of the semester are made once the weekly reports are approved.")).toBeInTheDocument();
  });
});
