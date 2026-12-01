import { cleanup, render, screen } from "@testing-library/svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiPath, midReportOverviewPath, midReportPath } from "#lib/constants/api.ts";
import { PeriodKind } from "#lib/constants/class-report.ts";
import { CLASS_ID, mockApi, ok, validAcademicYear, validClass } from "./academic-fixtures.ts";

const pageState = vi.hoisted(() => ({ params: { id: "7c1e0000-0000-4000-8000-000000000001" } }));
vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto: vi.fn() }));
vi.mock("$app/state", () => ({ page: pageState }));

const { default: Overview } = await import("#lib/components/class-report/ClassPeriodOverview.svelte");

const YEAR = validAcademicYear();
const SEMESTER = YEAR.semesters[0]!.id;
const ANA = "a0000000-0000-4000-8000-000000000001";
const BUDI = "a0000000-0000-4000-8000-000000000002";
const MATH = "5a000000-0000-4000-8000-0000000000e1";
const DANCE = "5a000000-0000-4000-8000-0000000000d1";
const review = { can_send: false, can_submit: false, can_review: false, not_ready_students: 0, reviews: [], delivery: null, can_resend: false };
const report = {
  id: "d0000000-0000-4000-8000-000000000001",
  class: { id: CLASS_ID, name: "Grade 1 Alpha" },
  semester: { id: SEMESTER, name: "Semester 1", position: 1, start_date: "2026-07-01", mid_date: "2026-09-30", period_end: "2026-12-18", kind: "SEMESTER" },
  status: "DRAFT",
  version: 1,
  pillars: [],
  ...review,
};
const overview = {
  activities: [{ id: MATH, name: "Math", pillar: "INTELLECT" }, { id: DANCE, name: "Dance", pillar: "PASSION" }],
  students: [
    { id: ANA, full_name: "Ana Lestari", nick_name: "Ana", activities: { [MATH]: "DONE", [DANCE]: "DONE" } },
    { id: BUDI, full_name: "Budi Santoso", nick_name: "Budi", activities: { [MATH]: "PARTIAL", [DANCE]: "EMPTY" } },
  ],
};
const klass = validClass({ academic_year_id: YEAR.id });

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("the progress of the Semester report in the Overview of a class", () => {
  it("shows how far the students are in each activity under its pillar, with the students who are done, and the way to the report", async () => {
    mockApi({ [ApiPath.CLASSES]: [ok([klass])], [ApiPath.ACADEMIC_YEARS]: [ok([YEAR])], [midReportPath(CLASS_ID, SEMESTER, PeriodKind.SEMESTER)]: [ok(report)], [midReportOverviewPath(CLASS_ID, SEMESTER, PeriodKind.SEMESTER)]: [ok(overview)] });
    render(Overview, { kind: PeriodKind.SEMESTER });

    expect(await screen.findByText("Math")).toBeInTheDocument();
    expect(screen.getByText("Dance")).toBeInTheDocument();
    expect(screen.getByText("Intellect")).toBeInTheDocument();
    // Ana is done in both; Budi has one in progress and one not started.
    expect(screen.getAllByText("1 of 2 students written")).toHaveLength(2);
    expect(screen.getByText("1 / 2")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open Semester" })).toHaveAttribute("href", `/classes/${CLASS_ID}/semester?semester=${SEMESTER}`);
  });

  it("says so when the academic year has no semester", async () => {
    mockApi({ [ApiPath.CLASSES]: [ok([klass])], [ApiPath.ACADEMIC_YEARS]: [ok([{ ...YEAR, semesters: [] }])] });
    render(Overview, { kind: PeriodKind.SEMESTER });

    expect(await screen.findByText("There is no semester in the academic year of this class yet.")).toBeInTheDocument();
  });
});
