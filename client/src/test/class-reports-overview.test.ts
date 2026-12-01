import { cleanup, render, screen, within } from "@testing-library/svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiPath, classReportOverviewPath, classReportPath, midReportOverviewPath, midReportPath } from "#lib/constants/api.ts";
import { PeriodKind } from "#lib/constants/class-report.ts";
import { readMonth } from "#lib/utils/class-report.ts";
import { CLASS_ID, mockApi, ok, validAcademicYear, validClass } from "./academic-fixtures.ts";
import { monthlyRow, periodRow } from "#lib/utils/class-reports-overview.ts";

const pageState = vi.hoisted(() => ({ params: { id: "7c1e0000-0000-4000-8000-000000000001" } }));
vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto: vi.fn() }));
vi.mock("$app/state", () => ({ page: pageState }));

const { default: Card } = await import("#lib/components/class-report/ClassReportsOverview.svelte");

const YEAR = validAcademicYear();
const SEMESTER = YEAR.semesters[0]!.id;
const MONTH = readMonth(null);
const ANA = "a0000000-0000-4000-8000-000000000001";
const BUDI = "a0000000-0000-4000-8000-000000000002";
const MATH = "5a000000-0000-4000-8000-0000000000e1";
const klass = validClass({ academic_year_id: YEAR.id });
const review = { can_send: false, can_submit: false, can_review: false, not_ready_students: 0, reviews: [], can_resend: false };
const monthlyReport = { id: "d0000000-0000-4000-8000-000000000001", month: MONTH, status: "DRAFT", version: 1, subjects: [], delivery: null, ...review };
const monthlyOverview = {
  month: MONTH,
  status: "DRAFT",
  subjects: [{ id: MATH, name: "Mathematics", pillar: null }],
  students: [
    { id: ANA, full_name: "Ana Lestari", nick_name: "Ana", homeroom: "DONE", subjects: { [MATH]: "DONE" } },
    { id: BUDI, full_name: "Budi Santoso", nick_name: "Budi", homeroom: "EMPTY", subjects: { [MATH]: "PARTIAL" } },
  ],
};
const midReport = {
  id: "d0000000-0000-4000-8000-000000000002",
  class: { id: CLASS_ID, name: "Grade 1 Alpha" },
  semester: { id: SEMESTER, name: "Semester 1", position: 1, start_date: "2026-07-01", mid_date: "2026-09-30", period_end: "2026-09-30", kind: "MID_SEMESTER" },
  status: "APPROVED",
  version: 1,
  pillars: [],
  delivery: { state: "SCHEDULED", send_on: "2026-12-05", sent_at: null, guardian_count: 2, acknowledged_count: 0, note: null, can_send: false },
  ...review,
};
const midOverview = { activities: [{ id: MATH, name: "Math", pillar: "INTELLECT" }], students: [{ id: ANA, full_name: "Ana Lestari", nick_name: "Ana", activities: { [MATH]: "DONE" } }] };

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("the reports running for a class", () => {
  it("builds a row for the month and one for the semester with who is not done, what is missing, and the way to each student", () => {
    const month = monthlyRow(CLASS_ID, monthlyReport as never, monthlyOverview as never);
    expect(month).toMatchObject({ done: 1, total: 2, status: "DRAFT", delivery: null });
    expect(month.notDone).toEqual([{ id: BUDI, name: "Budi Santoso", missing: ["Mathematics", "Homeroom Parts"], href: `/classes/${CLASS_ID}/monthly-report/students/${BUDI}?month=${MONTH}` }]);
    const mid = periodRow(PeriodKind.MID_SEMESTER, CLASS_ID, midReport as never, midOverview as never);
    expect(mid).toMatchObject({ done: 1, total: 1, delivery: { label: "Sends on", date: "2026-12-05" } });
    expect(mid.notDone).toEqual([]);
    expect(month.parts).toEqual([{ name: "Homeroom Parts", count: 1, href: month.notDone[0]!.href }, { name: "Mathematics", count: 1, href: month.notDone[0]!.href }]);
  });

  it("tells for each report its status, how many are done, and when it goes out, and names who is not done", async () => {
    mockApi({
      [ApiPath.CLASSES]: [ok([klass])],
      [ApiPath.ACADEMIC_YEARS]: [ok([YEAR])],
      [classReportPath(CLASS_ID, MONTH)]: [ok(monthlyReport)],
      [classReportOverviewPath(CLASS_ID, MONTH)]: [ok(monthlyOverview)],
      [midReportPath(CLASS_ID, SEMESTER, PeriodKind.MID_SEMESTER)]: [ok(midReport)],
      [midReportOverviewPath(CLASS_ID, SEMESTER, PeriodKind.MID_SEMESTER)]: [ok(midOverview)],
    });
    render(Card);

    const monthly = (await screen.findByRole("link", { name: "Monthly Report" })).closest("li")!;
    expect(monthly.textContent).toContain("1 of 2 students done");
    // What is left is told by part with how many lack it, each opening the first student without it, and the students are one count away.
    expect(within(monthly).getByText("Still to write")).toBeInTheDocument();
    expect(within(monthly).getByRole("link", { name: /^Mathematics/ })).toHaveAttribute("href", `/classes/${CLASS_ID}/monthly-report/students/${BUDI}?month=${MONTH}`);
    expect(within(monthly).getByRole("link", { name: /^Homeroom Parts/ })).toBeInTheDocument();
    expect(within(monthly).getByRole("button", { name: "1 students not done" })).toBeInTheDocument();
    const mid = (await screen.findByRole("link", { name: "Mid Semester Report" })).closest("li")!;
    expect(within(mid).getByText("All students are done.")).toBeInTheDocument();
    expect(within(mid).getByText("Sends on 5 Dec")).toBeInTheDocument();
  });
});
