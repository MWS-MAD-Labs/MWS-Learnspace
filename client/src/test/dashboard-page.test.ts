import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiPath, attendanceOverviewPath } from "#lib/constants/api.ts";
import { ButtonLabel, ChartText, ClassTableText, NavLabel, RecapText, SchoolSummaryText } from "#lib/constants/copy.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { CLASS_ID, mockApi, ok, validAcademicYear, validAssignment, validClass } from "./academic-fixtures.ts";
import { attendanceOverview, overviewClass, overviewTotals } from "./attendance-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto: vi.fn() }));

const { default: HomePage } = await import("../routes/(app)/+page.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");
const { holidays } = await import("#lib/stores/holidays.svelte.ts");

const TODAY = "2026-11-02";
const TEACHER = [Permission.USE, Permission.ATTENDANCE_RECORD];
const MANAGER = [Permission.USE, Permission.ATTENDANCE_READ, Permission.ATTENDANCE_MANAGE];

const routes = (extra: Parameters<typeof mockApi>[0] = {}) => ({
  [ApiPath.ACADEMIC_YEARS]: [ok([validAcademicYear()])],
  [ApiPath.CLASSES]: [ok([])],
  [ApiPath.MY_TEACHING_ASSIGNMENTS]: [ok([])],
  [ApiPath.MY_SUPPORT_STUDENTS]: [ok([])],
  [attendanceOverviewPath(TODAY, TODAY)]: [ok(attendanceOverview([], { from: TODAY, to: TODAY, school_days: 1, daily: [] }))],
  ...extra,
});

const renderAs = (permissions: string[] = TEACHER) => {
  session.user = validMe({ permissions });
  holidays.set([]);
  return render(HomePage);
};
const requested = (fetch: ReturnType<typeof vi.fn>, part: string) => fetch.mock.calls.map(([input]) => String(input)).filter((url) => url.includes(part));

describe("home page", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(`${TODAY}T03:00:00Z`));
  });

  afterEach(() => {
    session.user = null;
    holidays.reset();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  describe("school summary", () => {
    // Today is a Monday, so the first week is clipped to that one day.
    const OVERVIEW = attendanceOverviewPath(TODAY, TODAY);
    const MONTH = attendanceOverviewPath("2026-11-01", TODAY);
    const A = "7c1e0000-0000-4000-8000-0000000000a1";
    const B = "7c1e0000-0000-4000-8000-0000000000b2";
    const UNIT_A = "b2c40000-0000-4000-8000-0000000000a1";
    const UNIT_B = "b2c40000-0000-4000-8000-0000000000b2";
    const GRADE_1 = "d9e00000-0000-4000-8000-0000000000a1";
    const GRADE_7 = "d9e00000-0000-4000-8000-0000000000b2";
    const klass = (name: string, students: number, notRecorded: number, id: string) =>
      overviewClass({
        class: { id, name, grade_name: "Grade 1" },
        student_count: students,
        totals: overviewTotals({ PRESENT: students - notRecorded, NOT_RECORDED: notRecorded }),
        attendance_rate: students === notRecorded ? null : 100,
      });
    const classes = [
      validClass({ id: A, name: "Class A", unit: { id: UNIT_A, name: "Primary" }, grade: { id: GRADE_1, name: "Grade 1" } }),
      validClass({ id: B, name: "Class B", unit: { id: UNIT_B, name: "Secondary" }, grade: { id: GRADE_7, name: "Grade 7" } }),
    ];
    const overview = attendanceOverview([klass("Class A", 4, 1, A), klass("Class B", 4, 3, B)]);
    const summaryRoutes = (extra: Parameters<typeof mockApi>[0] = {}) =>
      routes({ [ApiPath.CLASSES]: [ok(classes)], [OVERVIEW]: [ok(overview)], ...extra });
    const radio = (name: string) => screen.getByRole("radio", { name });
    const chooseOption = async (label: RegExp, option: string) => {
      await userEvent.click(screen.getByRole("button", { name: label }));
      await userEvent.click(screen.getByRole("option", { name: option }));
    };

    it("shows the numbers and the two charts of the school, for the current week by default", async () => {
      mockApi(summaryRoutes());
      renderAs(MANAGER);

      expect(await screen.findByRole("heading", { name: SchoolSummaryText.TITLE })).toBeInTheDocument();
      expect(await screen.findByText(SchoolSummaryText.ATTENDANCE_RATE)).toBeInTheDocument();
      const tiles = screen.getAllByRole("term").map((term) => [term.textContent, term.nextElementSibling?.textContent]);
      expect(tiles).toEqual([
        [SchoolSummaryText.ATTENDANCE_RATE, "66.7%"],
        [SchoolSummaryText.RECORDING_COVERAGE, "50%"],
        [SchoolSummaryText.NOT_RECORDED, "4"],
        [SchoolSummaryText.STUDENTS, "8"],
      ]);
      expect(screen.getByText(`2 ${SchoolSummaryText.CLASSES_WORD} · 2 ${SchoolSummaryText.HOMEROOM_WORD} · 1 ${SchoolSummaryText.SE_WORD}`)).toBeInTheDocument();
      expect(screen.getByText(ChartText.TREND_TITLE)).toBeInTheDocument();
      expect(screen.getByText(ChartText.COMPOSITION_TITLE)).toBeInTheDocument();
      expect(radio(RecapText.WEEK)).toBeChecked();
    });

    it("has no table or search, and lists only the classes still to record, each a way to its attendance", async () => {
      mockApi(summaryRoutes());
      renderAs(MANAGER);
      await screen.findByText(SchoolSummaryText.ATTENDANCE_RATE);

      expect(screen.queryByRole("table", { name: /analytics/i })).toBeNull();
      expect(screen.queryByRole("searchbox")).toBeNull();
      const pending = screen.queryByRole("list", { name: SchoolSummaryText.STILL_TO_RECORD_LABEL });
      for (const link of pending ? within(pending).getAllByRole("link") : []) expect(link.getAttribute("href")).toMatch(/\/attendance$/);
    });

    it("names the period in a few words and keeps the dates for a tooltip", async () => {
      mockApi(summaryRoutes());
      renderAs(MANAGER);
      await screen.findByText(SchoolSummaryText.ATTENDANCE_RATE);

      const label = screen.getByText(RecapText.THIS_WEEK);
      expect(label).toHaveAttribute("title", expect.stringContaining("Monday, 2 November 2026"));
      expect(screen.queryByText(/2026-1/)).toBeNull();
    });

    it("shows a subject teacher the summary of their own class only", async () => {
      const ownOverview = attendanceOverview([overviewClass({ class: { id: CLASS_ID, name: "Grade 1 Alpha", grade_name: "Grade 1" }, student_count: 2 })], {
        from: TODAY,
        to: TODAY,
        school_days: 1,
        scope: { classes: 1, students: 2, homeroom_teachers: 0, se_teachers: 0 },
      });
      const fetch = mockApi(routes({
        [ApiPath.CLASSES]: [ok([validClass()])],
        [ApiPath.MY_TEACHING_ASSIGNMENTS]: [ok([validAssignment()])],
        [OVERVIEW]: [ok(ownOverview)],
      }));
      renderAs(TEACHER);
      expect(await screen.findByRole("heading", { name: SchoolSummaryText.TITLE })).toBeInTheDocument();
      await vi.waitFor(() => expect(requested(fetch, "/overview")).toEqual([OVERVIEW]));
      expect(requested(fetch, "/attendance?")).toEqual([]);
      expect(screen.getByRole("button", { name: `${ClassTableText.ACADEMIC_YEAR} 2026/2027` })).toBeInTheDocument();
      await userEvent.click(screen.getByRole("button", { name: `${ClassTableText.UNIT} ${ClassTableText.ALL_UNITS}` }));
      expect(screen.getAllByRole("option").map((option) => option.textContent?.trim())).toEqual([ClassTableText.ALL_UNITS, "Elementary"]);
      await userEvent.keyboard("{Escape}");
      await userEvent.click(screen.getByRole("button", { name: `${ClassTableText.GRADE} ${ClassTableText.ALL_GRADES}` }));
      expect(screen.getAllByRole("option").map((option) => option.textContent?.trim())).toEqual([ClassTableText.ALL_GRADES, "Grade 1"]);
    });

    it("asks for another period when a tab is picked, and calls it by a short name", async () => {
      const fetch = mockApi(summaryRoutes({ [MONTH]: [ok(overview)] }));
      renderAs(MANAGER);
      await screen.findByText(SchoolSummaryText.ATTENDANCE_RATE);

      await userEvent.click(radio(RecapText.MONTH));

      expect(await screen.findByText(RecapText.THIS_MONTH)).toBeInTheDocument();
      expect(requested(fetch, "/overview").at(-1)).toBe(MONTH);
    });

    it("picks a single day as Today", async () => {
      mockApi(summaryRoutes());
      renderAs(MANAGER);
      await screen.findByText(SchoolSummaryText.ATTENDANCE_RATE);

      await userEvent.click(radio(RecapText.DAY));

      expect(await screen.findByText(RecapText.TODAY)).toBeInTheDocument();
    });

    it("sends the unit and the grade that were picked, and offers only grades of that unit", async () => {
      const fetch = mockApi(
        summaryRoutes({
          [attendanceOverviewPath(TODAY, TODAY, { unitId: UNIT_B })]: [ok(attendanceOverview([klass("Class B", 4, 3, B)]))],
          [attendanceOverviewPath(TODAY, TODAY, { unitId: UNIT_B, gradeId: GRADE_7 })]: [ok(attendanceOverview([klass("Class B", 4, 3, B)]))],
        }),
      );
      renderAs(MANAGER);
      await screen.findByText(SchoolSummaryText.ATTENDANCE_RATE);

      await chooseOption(new RegExp(`^${ClassTableText.UNIT}`), "Secondary");
      await vi.waitFor(() => expect(requested(fetch, "/overview").at(-1)).toBe(attendanceOverviewPath(TODAY, TODAY, { unitId: UNIT_B })));
      await userEvent.click(screen.getByRole("button", { name: new RegExp(`^${ClassTableText.GRADE}`) }));
      expect(screen.getAllByRole("option").map((option) => option.textContent?.trim())).toEqual([ClassTableText.ALL_GRADES, "Grade 7"]);
      await userEvent.click(screen.getByRole("option", { name: "Grade 7" }));

      await vi.waitFor(() => expect(requested(fetch, "/overview").at(-1)).toBe(attendanceOverviewPath(TODAY, TODAY, { unitId: UNIT_B, gradeId: GRADE_7 })));
    });

    it("drops a grade the new unit does not have, and resets both filters", async () => {
      const fetch = mockApi(
        summaryRoutes({
          [attendanceOverviewPath(TODAY, TODAY, { gradeId: GRADE_1 })]: [ok(overview)],
          [attendanceOverviewPath(TODAY, TODAY, { unitId: UNIT_B })]: [ok(overview)],
        }),
      );
      renderAs(MANAGER);
      await screen.findByText(SchoolSummaryText.ATTENDANCE_RATE);
      await chooseOption(new RegExp(`^${ClassTableText.GRADE}`), "Grade 1");
      await vi.waitFor(() => expect(requested(fetch, "/overview").at(-1)).toBe(attendanceOverviewPath(TODAY, TODAY, { gradeId: GRADE_1 })));

      await chooseOption(new RegExp(`^${ClassTableText.UNIT}`), "Secondary");
      await vi.waitFor(() => expect(requested(fetch, "/overview").at(-1)).toBe(attendanceOverviewPath(TODAY, TODAY, { unitId: UNIT_B })));
      await userEvent.click(screen.getByRole("button", { name: ClassTableText.RESET_FILTERS }));

      await vi.waitFor(() => expect(requested(fetch, "/overview").at(-1)).toBe(OVERVIEW));
      expect(screen.queryByRole("button", { name: ClassTableText.RESET_FILTERS })).toBeNull();
    });

    it("switches academic year and leaves historical staffing unavailable", async () => {
      const oldYear = validAcademicYear({ id: "8a1b0000-0000-4000-8000-000000000099", name: "2025/2026", start_date: "2025-07-01", end_date: "2026-06-30", is_active: false, semesters: [] });
      const oldClass = validClass({ id: "7c1e0000-0000-4000-8000-000000000099", academic_year_id: oldYear.id, name: "Old Class" });
      const oldOverview = attendanceOverview([klass("Old Class", 5, 0, oldClass.id)], {
        from: "2026-06-29",
        to: "2026-06-30",
        scope: { classes: 1, students: 5, homeroom_teachers: null, se_teachers: null },
      });
      const oldOverviewPath = attendanceOverviewPath("2026-06-29", "2026-06-30");
      const fetch = mockApi(routes({
        [ApiPath.ACADEMIC_YEARS]: [ok([validAcademicYear(), oldYear])],
        [ApiPath.CLASSES]: [ok(classes)],
        [`${ApiPath.CLASSES}?academic_year_id=${oldYear.id}`]: [ok([oldClass])],
        [OVERVIEW]: [ok(overview)],
        [oldOverviewPath]: [ok(oldOverview)],
      }));
      renderAs(MANAGER);
      await screen.findByText(SchoolSummaryText.ATTENDANCE_RATE);

      await chooseOption(new RegExp(`^${ClassTableText.ACADEMIC_YEAR}`), oldYear.name);

      await vi.waitFor(() => expect(requested(fetch, "/overview").at(-1)).toBe(oldOverviewPath));
      const values = screen.getAllByRole("term").map((term) => [term.textContent, term.nextElementSibling?.textContent]);
      expect(values).toContainEqual([SchoolSummaryText.STUDENTS, "5"]);
      expect(screen.getByText(`1 ${SchoolSummaryText.CLASS_WORD}`)).toBeInTheDocument();
    });

    it("drops a slow answer that arrives after a newer period was picked", async () => {
      const slow: { resolve?: (response: Response) => void } = {};
      const reply = (data: unknown) => new Response(JSON.stringify({ data }), { status: 200 });
      const plain = mockApi(summaryRoutes({ [MONTH]: [ok(attendanceOverview([klass("Class B", 4, 0, B)]))] }));
      vi.stubGlobal(
        "fetch",
        vi.fn((input: RequestInfo | URL) => {
          if (String(input).endsWith(OVERVIEW)) return new Promise<Response>((resolve) => (slow.resolve = resolve));
          return plain(input);
        }),
      );
      renderAs(MANAGER);
      await vi.waitFor(() => expect(slow.resolve).toBeDefined());
      await vi.waitFor(() => expect(radio(RecapText.MONTH)).toBeInTheDocument());

      await userEvent.click(radio(RecapText.MONTH));
      await vi.waitFor(() => expect(screen.getAllByRole("term").map((term) => term.nextElementSibling?.textContent)).toContain("4"));
      slow.resolve?.(reply(attendanceOverview([klass("Class A", 40, 0, A)])));
      await new Promise((resolve) => setTimeout(resolve, 20));

      const students = screen.getAllByRole("term").find((term) => term.textContent === SchoolSummaryText.STUDENTS);
      expect(students?.nextElementSibling?.textContent).toBe("4");
    });

    it("says so when no class matches", async () => {
      mockApi(summaryRoutes({ [OVERVIEW]: [ok(attendanceOverview([]))] }));
      renderAs(MANAGER);

      expect(await screen.findByText(SchoolSummaryText.NO_CLASSES)).toBeInTheDocument();
    });

    it("shows the failure state of the summary alone, and tries again", async () => {
      mockApi(summaryRoutes({ [OVERVIEW]: [{ status: 500, body: {} }, ok(overview)] }));
      renderAs(MANAGER);

      await userEvent.click(await screen.findByRole("button", { name: ButtonLabel.TRY_AGAIN }));

      expect(await screen.findByText(SchoolSummaryText.ATTENDANCE_RATE)).toBeInTheDocument();
    });
  });

  describe("everything else", () => {
    it("says there is nothing to do for someone without classes or the right to see every class", async () => {
      mockApi(routes());
      renderAs();

      expect(await screen.findByRole("heading", { name: SchoolSummaryText.TITLE })).toBeInTheDocument();
      expect(await screen.findByText(SchoolSummaryText.NO_CLASSES)).toBeInTheDocument();
      expect(screen.getByRole("heading", { level: 1, name: NavLabel.DASHBOARD })).toBeInTheDocument();
    });

    it("shows the failure state and tries again", async () => {
      mockApi(routes({ [ApiPath.ACADEMIC_YEARS]: [{ status: 500, body: {} }, ok([validAcademicYear()])] }));
      renderAs();

      await userEvent.click(await screen.findByRole("button", { name: ButtonLabel.TRY_AGAIN }));

      expect(await screen.findByText(SchoolSummaryText.NO_CLASSES)).toBeInTheDocument();
    });
  });
});
