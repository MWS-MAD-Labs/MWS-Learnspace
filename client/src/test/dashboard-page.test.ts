import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TeacherRole } from "#lib/constants/academic.ts";
import { ApiPath, attendanceOverviewPath, classAttendancePath } from "#lib/constants/api.ts";
import { AttendanceStatus } from "#lib/constants/attendance.ts";
import { ButtonLabel, ChartText, ClassTableText, ClassText, DashboardText, DutyHint, ListText, RecapText, SchoolSummaryText } from "#lib/constants/copy.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { classAttendanceRoute } from "#lib/constants/routes.ts";
import { CLASS_ID, OTHER_CLASS_ID, mockApi, ok, validAcademicYear, validAssignment, validClass, validSupportedStudent } from "./academic-fixtures.ts";
import { attendanceDay, attendanceOverview, overviewClass, overviewTotals, record, recorded, zed } from "./attendance-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";
import { holidayItem } from "./holiday-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto: vi.fn() }));

const { default: HomePage } = await import("../routes/(app)/+page.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");
const { holidays } = await import("#lib/stores/holidays.svelte.ts");

const TODAY = "2026-11-02";
const FRIDAY = "2026-10-30";
const TEACHER = [Permission.USE, Permission.ATTENDANCE_RECORD];
const MANAGER = [Permission.USE, Permission.ATTENDANCE_READ, Permission.ATTENDANCE_MANAGE];

const homeroom = validAssignment({ role: TeacherRole.HOMEROOM, subject: null });
const secondClass = validAssignment({ class: { ...validAssignment().class, id: OTHER_CLASS_ID, name: "Grade 2 Beta" } });

const routes = (extra: Parameters<typeof mockApi>[0] = {}) => ({
  [ApiPath.ACADEMIC_YEARS]: [ok([validAcademicYear()])],
  [ApiPath.MY_TEACHING_ASSIGNMENTS]: [ok([])],
  [ApiPath.MY_SUPPORT_STUDENTS]: [ok([])],
  ...extra,
});

const renderAs = (permissions: string[] = TEACHER) => {
  session.user = validMe({ permissions });
  holidays.set([]);
  return render(HomePage);
};
const table = () => screen.getByRole("table", { name: DashboardText.MY_CLASSES_CAPTION });
const rows = () => within(table()).getAllByRole("row").slice(1);
const cells = (row: HTMLElement) => within(row).getAllByRole("cell").map((cell) => cell.textContent?.trim());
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

  describe("my classes", () => {
    it("shows a class with its students, what is submitted, and what is left, and links to take attendance on that day", async () => {
      mockApi(
        routes({
          [ApiPath.MY_TEACHING_ASSIGNMENTS]: [ok([homeroom])],
          [classAttendancePath(CLASS_ID, TODAY)]: [ok(attendanceDay([recorded(AttendanceStatus.PRESENT, { can_edit: false }), zed()]))],
        }),
      );
      renderAs();

      const link = await screen.findByRole("link", { name: DashboardText.TAKE_ATTENDANCE });

      expect(link).toHaveAttribute("href", classAttendanceRoute(CLASS_ID, TODAY));
      expect(cells(rows()[0]!).slice(0, 5)).toEqual(["Grade 1 Alpha", `1 ${ListText.ASSIGNMENT_ONE}`, "2", "1", "1"]);
      await userEvent.click(within(rows()[0]!).getByRole("button", { name: `1 ${ListText.ASSIGNMENT_ONE}` }));
      const list = screen.getByRole("dialog", { name: `${ListText.ASSIGNMENT_LIST}: Grade 1 Alpha` });
      expect(within(list).getByText("Homeroom")).toBeInTheDocument();
      expect(within(list).getByText(DutyHint.HOMEROOM)).toBeInTheDocument();
      expect(rows()[0]!.classList.contains("needs-attendance")).toBe(true);
    });

    it("only offers to view a class the user cannot record", async () => {
      mockApi(
        routes({
          [ApiPath.MY_TEACHING_ASSIGNMENTS]: [ok([validAssignment()])],
          [classAttendancePath(CLASS_ID, TODAY)]: [ok(attendanceDay([record({ can_edit: false }), zed({ can_edit: false })]))],
        }),
      );
      renderAs();

      expect(await screen.findByRole("link", { name: DashboardText.VIEW })).toHaveAttribute("href", classAttendanceRoute(CLASS_ID, TODAY));
      expect(screen.queryByRole("link", { name: DashboardText.TAKE_ATTENDANCE })).toBeNull();
      expect(rows()[0]!.classList.contains("needs-attendance")).toBe(false);
    });

    it("offers to view once the user has submitted everything they can record", async () => {
      mockApi(
        routes({
          [ApiPath.MY_TEACHING_ASSIGNMENTS]: [ok([homeroom])],
          [classAttendancePath(CLASS_ID, TODAY)]: [ok(attendanceDay([recorded(AttendanceStatus.PRESENT), recorded(AttendanceStatus.PRESENT, { student: zed().student })]))],
        }),
      );
      renderAs();

      expect(await screen.findByRole("link", { name: DashboardText.VIEW })).toBeInTheDocument();
      expect(cells(rows()[0]!).slice(2, 5)).toEqual(["2", "2", "0"]);
    });

    it("shows the classes of supported students as Special Education, once even if the user teaches there too", async () => {
      mockApi(
        routes({
          [ApiPath.MY_TEACHING_ASSIGNMENTS]: [ok([validAssignment()])],
          [ApiPath.MY_SUPPORT_STUDENTS]: [ok([validSupportedStudent(), validSupportedStudent({ id: "5d2c0000-0000-4000-8000-000000000010", class: { id: OTHER_CLASS_ID, name: "Grade 2 Beta" } })])],
          [classAttendancePath(CLASS_ID, TODAY)]: [ok(attendanceDay([record({ can_edit: false })]))],
          [classAttendancePath(OTHER_CLASS_ID, TODAY)]: [ok(attendanceDay([record()]))],
        }),
      );
      renderAs();

      await screen.findByRole("table", { name: DashboardText.MY_CLASSES_CAPTION });

      expect(rows().map((row) => cells(row).slice(0, 2))).toEqual([
        ["Grade 1 Alpha", `2 ${ListText.ASSIGNMENT_MANY}`],
        ["Grade 2 Beta", `1 ${ListText.ASSIGNMENT_ONE}`],
      ]);
      await userEvent.click(within(rows()[0]!).getByRole("button", { name: `2 ${ListText.ASSIGNMENT_MANY}` }));
      expect(within(screen.getByRole("dialog")).getAllByRole("listitem").map((item) => item.textContent?.replace(/\s+/g, " ").trim())).toEqual([
        `Mathematics ${DutyHint.SUBJECT}`,
        `${DashboardText.SUPPORT_DUTY} ${DutyHint.SUPPORT}`,
      ]);
    });

    it("shows a class whose day could not be loaded with dashes, and the others as usual", async () => {
      mockApi(
        routes({
          [ApiPath.MY_TEACHING_ASSIGNMENTS]: [ok([homeroom, secondClass])],
          [classAttendancePath(CLASS_ID, TODAY)]: [{ status: 500, body: {} }],
          [classAttendancePath(OTHER_CLASS_ID, TODAY)]: [ok(attendanceDay([record()]))],
        }),
      );
      renderAs();
      await screen.findByRole("table", { name: DashboardText.MY_CLASSES_CAPTION });

      expect(cells(rows()[0]!).slice(2, 5)).toEqual([ClassText.EMPTY_VALUE, ClassText.EMPTY_VALUE, ClassText.EMPTY_VALUE]);
      expect(within(rows()[0]!).getByText(DashboardText.CLASS_FAILED)).toBeInTheDocument();
      expect(within(rows()[1]!).getByRole("link", { name: DashboardText.TAKE_ATTENDANCE })).toBeInTheDocument();
    });

    it("still shows supported classes when the assignments could not be loaded, and says so", async () => {
      mockApi(
        routes({
          [ApiPath.MY_TEACHING_ASSIGNMENTS]: [{ status: 500, body: {} }],
          [ApiPath.MY_SUPPORT_STUDENTS]: [ok([validSupportedStudent()])],
          [classAttendancePath(CLASS_ID, TODAY)]: [ok(attendanceDay([record()]))],
        }),
      );
      renderAs();

      expect(await screen.findByText(DashboardText.FAILED)).toBeInTheDocument();
      expect(rows()).toHaveLength(1);
    });

    it("asks for each class once, for the same day", async () => {
      const fetch = mockApi(
        routes({
          [ApiPath.MY_TEACHING_ASSIGNMENTS]: [ok([homeroom, secondClass])],
          [classAttendancePath(CLASS_ID, TODAY)]: [ok(attendanceDay([record()]))],
          [classAttendancePath(OTHER_CLASS_ID, TODAY)]: [ok(attendanceDay([record()]))],
        }),
      );
      renderAs();
      await screen.findByRole("table", { name: DashboardText.MY_CLASSES_CAPTION });

      expect(requested(fetch, "/attendance?").sort()).toEqual([classAttendancePath(CLASS_ID, TODAY), classAttendancePath(OTHER_CLASS_ID, TODAY)].sort());
    });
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
        [SchoolSummaryText.STUDENTS, "8"],
        [SchoolSummaryText.NOT_RECORDED, "4"],
        [SchoolSummaryText.CLASSES, "2"],
        [SchoolSummaryText.HOMEROOM_TEACHERS, "2"],
        [SchoolSummaryText.SE_TEACHERS, "1"],
      ]);
      expect(screen.getByText(ChartText.TREND_TITLE)).toBeInTheDocument();
      expect(screen.getByText(ChartText.COMPOSITION_TITLE)).toBeInTheDocument();
      expect(radio(RecapText.WEEK)).toBeChecked();
    });

    it("has no table, search or class list on the Dashboard", async () => {
      mockApi(summaryRoutes());
      renderAs(MANAGER);
      await screen.findByText(SchoolSummaryText.ATTENDANCE_RATE);

      expect(screen.queryByRole("table", { name: /analytics/i })).toBeNull();
      expect(screen.queryByRole("searchbox")).toBeNull();
      expect(screen.queryByText("Class A")).toBeNull();
    });

    it("names the period in a few words and keeps the dates for a tooltip", async () => {
      mockApi(summaryRoutes());
      renderAs(MANAGER);
      await screen.findByText(SchoolSummaryText.ATTENDANCE_RATE);

      const label = screen.getByText(RecapText.THIS_WEEK);
      expect(label).toHaveAttribute("title", expect.stringContaining("Monday, 2 November 2026"));
      expect(screen.queryByText(/2026-1/)).toBeNull();
    });

    it("does not request or show the school summary without attendance read", async () => {
      const fetch = mockApi(routes({ [ApiPath.MY_TEACHING_ASSIGNMENTS]: [ok([homeroom])], [classAttendancePath(CLASS_ID, TODAY)]: [ok(attendanceDay([record()]))] }));
      renderAs(TEACHER);
      await screen.findByRole("table", { name: DashboardText.MY_CLASSES_CAPTION });

      expect(screen.queryByRole("heading", { name: SchoolSummaryText.TITLE })).toBeNull();
      expect(requested(fetch, "/overview")).toEqual([]);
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
      expect(values).toContainEqual([SchoolSummaryText.CLASSES, "1"]);
      expect(values).toContainEqual([SchoolSummaryText.HOMEROOM_TEACHERS, "-"]);
      expect(values).toContainEqual([SchoolSummaryText.SE_TEACHERS, "-"]);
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

  describe("the day shown", () => {
    it("uses the last school day on a weekend, and says why", async () => {
      vi.setSystemTime(new Date("2026-11-01T03:00:00Z"));
      const fetch = mockApi(
        routes({ [ApiPath.MY_TEACHING_ASSIGNMENTS]: [ok([homeroom])], [classAttendancePath(CLASS_ID, FRIDAY)]: [ok(attendanceDay([record()]))] }),
      );
      renderAs();

      await screen.findByRole("table", { name: DashboardText.MY_CLASSES_CAPTION });
      expect(screen.getByRole("status")).toHaveTextContent(`${DashboardText.NO_SCHOOL_WEEKEND} ${DashboardText.SHOWING} Friday, ${FRIDAY}.`);
      expect(requested(fetch, "/attendance?")).toEqual([classAttendancePath(CLASS_ID, FRIDAY)]);
      expect(screen.getByRole("link", { name: DashboardText.TAKE_ATTENDANCE })).toHaveAttribute("href", classAttendanceRoute(CLASS_ID, FRIDAY));
    });

    it("steps back over a holiday today, and names it", async () => {
      mockApi(routes({ [ApiPath.MY_TEACHING_ASSIGNMENTS]: [ok([homeroom])], [classAttendancePath(CLASS_ID, FRIDAY)]: [ok(attendanceDay([record()]))] }));
      session.user = validMe({ permissions: TEACHER });
      holidays.set([holidayItem({ name: "Idul Fitri", start_date: TODAY, end_date: TODAY })]);
      render(HomePage);

      expect(await screen.findByRole("link", { name: DashboardText.TAKE_ATTENDANCE })).toHaveAttribute("href", classAttendanceRoute(CLASS_ID, FRIDAY));
      expect(screen.getByRole("status")).toHaveTextContent(`${DashboardText.NO_SCHOOL_HOLIDAY} Idul Fitri.`);
    });

    it("shows no notice on a school day", async () => {
      mockApi(routes({ [ApiPath.MY_TEACHING_ASSIGNMENTS]: [ok([homeroom])], [classAttendancePath(CLASS_ID, TODAY)]: [ok(attendanceDay([record()]))] }));
      renderAs();
      await screen.findByRole("table", { name: DashboardText.MY_CLASSES_CAPTION });

      expect(screen.queryByRole("status")).toBeNull();
    });

    it("waits for the holidays before choosing the day", async () => {
      const fetch = mockApi(routes({ [ApiPath.MY_TEACHING_ASSIGNMENTS]: [ok([homeroom])], [classAttendancePath(CLASS_ID, FRIDAY)]: [ok(attendanceDay([record()]))] }));
      session.user = validMe({ permissions: TEACHER });
      holidays.reset();
      render(HomePage);

      expect(await screen.findByRole("status")).toHaveTextContent(DashboardText.LOADING);
      expect(requested(fetch, "/attendance?")).toEqual([]);

      holidays.set([holidayItem({ start_date: TODAY, end_date: TODAY })]);

      expect(await screen.findByRole("link", { name: DashboardText.TAKE_ATTENDANCE })).toBeInTheDocument();
      expect(requested(fetch, "/attendance?")).toEqual([classAttendancePath(CLASS_ID, FRIDAY)]);
    });

    it("says attendance is not open, and asks for none, when the day is before the academic year", async () => {
      const fetch = mockApi(routes({ [ApiPath.ACADEMIC_YEARS]: [ok([validAcademicYear({ start_date: "2026-12-01" })])], [ApiPath.MY_TEACHING_ASSIGNMENTS]: [ok([homeroom])] }));
      renderAs();

      expect(await screen.findByText(DashboardText.NOT_OPEN)).toBeInTheDocument();
      expect(requested(fetch, "/attendance?")).toEqual([]);
    });

    it("says there is no academic year", async () => {
      mockApi(routes({ [ApiPath.ACADEMIC_YEARS]: [ok([validAcademicYear({ is_active: false })])] }));
      renderAs();

      expect(await screen.findByText(DashboardText.NO_YEAR)).toBeInTheDocument();
    });
  });

  describe("everything else", () => {
    it("says there is nothing to do for someone without classes or the right to see every class", async () => {
      mockApi(routes());
      renderAs();

      expect(await screen.findByText(DashboardText.NOTHING)).toBeInTheDocument();
      expect(screen.getByText(new RegExp(`${DashboardText.GREETING}, Test Teacher`))).toBeInTheDocument();
    });

    it("shows the failure state and tries again", async () => {
      mockApi(routes({ [ApiPath.ACADEMIC_YEARS]: [{ status: 500, body: {} }, ok([validAcademicYear()])] }));
      renderAs();

      await userEvent.click(await screen.findByRole("button", { name: ButtonLabel.TRY_AGAIN }));

      expect(await screen.findByText(DashboardText.NOTHING)).toBeInTheDocument();
    });
  });
});
