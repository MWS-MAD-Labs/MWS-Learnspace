import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiPath, classReportOverviewPath, classReportPath, midReportOverviewPath, midReportPath } from "#lib/constants/api.ts";
import { PeriodKind } from "#lib/constants/class-report.ts";
import { readMonth } from "#lib/utils/class-report.ts";
import { CLASS_ID, mockApi, ok, validAcademicYear, validClass } from "./academic-fixtures.ts";
import { monthlyRow, periodRow, periodsInSeason, stillInSeason } from "#lib/utils/class-reports-overview.ts";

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

  describe("the card, by the season of each report", () => {
    const SEMESTER_REPORT = midReportPath(CLASS_ID, SEMESTER, PeriodKind.SEMESTER);
    const at = (today: string) => {
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(new Date(`${today}T03:00:00Z`));
      return today.slice(0, 7);
    };
    const sent = (report: typeof midReport) => ({ ...report, delivery: { ...report.delivery, state: "SENT", sent_at: "2026-10-03T02:00:00Z" } });
    const routes = (month: string, extra: Record<string, ReturnType<typeof ok>[]> = {}) =>
      mockApi({
        [ApiPath.CLASSES]: [ok([klass])],
        [ApiPath.ACADEMIC_YEARS]: [ok([YEAR])],
        [classReportPath(CLASS_ID, month)]: [ok({ ...monthlyReport, month })],
        [classReportOverviewPath(CLASS_ID, month)]: [ok({ ...monthlyOverview, month })],
        ...extra,
      });
    const midRoutes = (report: unknown) => ({ [midReportPath(CLASS_ID, SEMESTER, PeriodKind.MID_SEMESTER)]: [ok(report)], [midReportOverviewPath(CLASS_ID, SEMESTER, PeriodKind.MID_SEMESTER)]: [ok(midOverview)] });
    const asked = (fetch: ReturnType<typeof mockApi>, part: string) => fetch.mock.calls.some(([input]) => String(input).includes(part));

    afterEach(() => vi.useRealTimers());

    it("shows only the monthly report before any period ends, and asks for no period report", async () => {
      const month = at("2026-07-15");
      const fetch = routes(month);
      render(Card);

      expect(await screen.findByRole("link", { name: "Monthly Report · July" })).toBeInTheDocument();
      expect(screen.queryByRole("group", { name: "Report shown" })).toBeNull();
      expect(asked(fetch, "mid-semester-reports")).toBe(false);
      expect(asked(fetch, "semester-reports")).toBe(false);
    });

    it("offers the Mid Semester report first in the month its period ends, and the monthly one behind the switch", async () => {
      const month = at("2026-09-10");
      routes(month, midRoutes(midReport));
      render(Card);

      expect(await screen.findByRole("link", { name: "Mid Semester Report · Semester 1" })).toBeInTheDocument();
      expect(screen.getByText("Sends on 5 Dec")).toBeInTheDocument();
      expect(screen.getByRole("radio", { name: "Mid Semester" })).toBeChecked();
      // The monthly report is still written in that month.
      await fireEvent.click(screen.getByRole("radio", { name: "Monthly" }));
      expect(await screen.findByRole("link", { name: "Monthly Report · September" })).toBeInTheDocument();
      expect(document.querySelector(".count")!.textContent).toBe("1 of 2 students done");
      expect(within(screen.getByRole("link", { name: /^Mathematics/ }).closest("li")!).getByText("1")).toBeInTheDocument();
      expect(screen.queryByRole("link", { name: /^Mid Semester Report/ })).toBeNull();
    });

    it("keeps the Mid Semester report after its month while it is not sent, and drops it once sent", async () => {
      let month = at("2026-10-12");
      routes(month, midRoutes(midReport));
      const first = render(Card);
      expect(await screen.findByRole("link", { name: "Mid Semester Report · Semester 1" })).toBeInTheDocument();
      first.unmount();

      month = at("2026-10-12");
      routes(month, midRoutes(sent(midReport)));
      render(Card);
      expect(await screen.findByRole("link", { name: "Monthly Report · October" })).toBeInTheDocument();
      expect(screen.queryByRole("link", { name: /^Mid Semester Report/ })).toBeNull();
      expect(screen.queryByRole("group", { name: "Report shown" })).toBeNull();
    });

    it("keeps the Semester report into the next semester while it is not sent", async () => {
      const month = at("2027-01-11");
      routes(month, {
        ...midRoutes(sent(midReport)),
        [SEMESTER_REPORT]: [ok({ ...midReport, semester: { ...midReport.semester, kind: "SEMESTER" } })],
        [`${SEMESTER_REPORT}/overview`]: [ok(midOverview)],
      });
      render(Card);

      expect(await screen.findByRole("link", { name: "Semester Report · Semester 1" })).toBeInTheDocument();
      expect(screen.getByRole("radio", { name: "Semester" })).toBeChecked();
    });
  });
});

describe("the season of a period report", () => {
  const semesters = YEAR.semesters;

  it("starts on the first day of the month its period ends, for the latest semester that has reached it", () => {
    expect(periodsInSeason(semesters, "2026-08-31")).toEqual([]);
    expect(periodsInSeason(semesters, "2026-09-01")).toEqual([{ kind: PeriodKind.MID_SEMESTER, semesterId: SEMESTER, endsThisMonth: true }]);
    expect(periodsInSeason(semesters, "2026-12-02")).toEqual([
      { kind: PeriodKind.MID_SEMESTER, semesterId: SEMESTER, endsThisMonth: false },
      { kind: PeriodKind.SEMESTER, semesterId: SEMESTER, endsThisMonth: true },
    ]);
    expect(periodsInSeason(semesters, "2027-03-01")[0]).toEqual({ kind: PeriodKind.MID_SEMESTER, semesterId: semesters[1]!.id, endsThisMonth: true });
  });

  it("has no Mid Semester report for a semester without a mid date", () => {
    expect(periodsInSeason([{ ...semesters[0]!, half_end_date: null }], "2026-12-02")).toEqual([{ kind: PeriodKind.SEMESTER, semesterId: SEMESTER, endsThisMonth: true }]);
  });

  it("lets a report leave once sent, but not in the month its period ends", () => {
    expect(stillInSeason({ delivery: { ...midReport.delivery, sent_at: "2026-10-03T02:00:00Z" } } as never, true)).toBe(true);
    expect(stillInSeason({ delivery: { ...midReport.delivery, sent_at: "2026-10-03T02:00:00Z" } } as never, false)).toBe(false);
    expect(stillInSeason({ delivery: null } as never, false)).toBe(true);
  });
});
