import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TeacherRole } from "#lib/constants/academic.ts";
import { ApiPath, attendanceOverviewPath, classAttendancePath } from "#lib/constants/api.ts";
import { AttendanceStatus } from "#lib/constants/attendance.ts";
import { ButtonLabel, ClassAnalyticsText, ClassTableText, ClassText, DashboardText } from "#lib/constants/copy.ts";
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
      expect(cells(rows()[0]!).slice(0, 5)).toEqual(["Grade 1 Alpha", "Homeroom", "2", "1", "1"]);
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
        ["Grade 1 Alpha", `Mathematics, ${DashboardText.SUPPORT_DUTY}`],
        ["Grade 2 Beta", DashboardText.SUPPORT_DUTY],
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

  describe("school recap", () => {
    const OVERVIEW = attendanceOverviewPath(TODAY, TODAY);
    const TREND = attendanceOverviewPath("2026-10-20", TODAY);
    const klass = (name: string, students: number, notRecorded: number, id: string) =>
      overviewClass({
        class: { id, name, grade_name: "Grade 1" },
        student_count: students,
        totals: overviewTotals({ PRESENT: students - notRecorded, NOT_RECORDED: notRecorded }),
        attendance_rate: students === notRecorded ? null : 100,
      });
    const A = "7c1e0000-0000-4000-8000-0000000000a1";
    const B = "7c1e0000-0000-4000-8000-0000000000b2";
    const C = "7c1e0000-0000-4000-8000-0000000000c3";

    const analyticsRoutes = (overview = attendanceOverview([klass("Class A", 4, 1, A), klass("Class B", 4, 3, B), klass("Class C", 4, 0, C)])) => routes({
      [ApiPath.CLASSES]: [ok([
        validClass({ id: A, name: "Class A" }),
        validClass({ id: B, name: "Class B" }),
        validClass({ id: C, name: "Class C" }),
      ])],
      [OVERVIEW]: [ok(overview)],
      [TREND]: [ok(attendanceOverview([], { from: "2026-10-20", to: TODAY }))],
    });

    it("shows school trend and all-class recap on Dashboard", async () => {
      const fetch = mockApi(analyticsRoutes());
      renderAs(MANAGER);

      const analyticsTable = await screen.findByRole("table", { name: ClassAnalyticsText.TABLE });
      await vi.waitFor(() => expect(requested(fetch, "/overview")).toContain(TREND));
      expect(await screen.findByRole("heading", { name: DashboardText.TREND_TITLE })).toBeInTheDocument();
      expect(screen.getByRole("img", { name: new RegExp(DashboardText.TREND_TITLE) })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /Period Day/ })).toBeInTheDocument();
      expect(screen.getByRole("heading", { name: ClassAnalyticsText.SUMMARY })).toBeInTheDocument();
      expect(within(analyticsTable).getByText("Class A")).toBeInTheDocument();
      expect(screen.queryByText("Recording Coverage by Class")).toBeNull();
    });

    it("does not request or show school recap without attendance read", async () => {
      const fetch = mockApi(routes({ [ApiPath.MY_TEACHING_ASSIGNMENTS]: [ok([homeroom])], [classAttendancePath(CLASS_ID, TODAY)]: [ok(attendanceDay([record()]))] }));
      renderAs(TEACHER);
      await screen.findByRole("table", { name: DashboardText.MY_CLASSES_CAPTION });

      expect(screen.queryByRole("table", { name: ClassAnalyticsText.TABLE })).toBeNull();
      expect(requested(fetch, "/overview")).toEqual([]);
    });

    it("filters the all-class recap on Dashboard", async () => {
      mockApi(analyticsRoutes());
      renderAs(MANAGER);
      const analyticsTable = await screen.findByRole("table", { name: ClassAnalyticsText.TABLE });

      await userEvent.click(screen.getByRole("button", { name: `${ClassTableText.GRADE} ${ClassTableText.ALL_GRADES}` }));
      await userEvent.click(screen.getByRole("option", { name: "Grade 1" }));

      expect(within(analyticsTable).getByText("Class A")).toBeInTheDocument();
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
      expect(screen.getByText(/Welcome/)).toBeInTheDocument();
    });

    it("shows the failure state and tries again", async () => {
      mockApi(routes({ [ApiPath.ACADEMIC_YEARS]: [{ status: 500, body: {} }, ok([validAcademicYear()])] }));
      renderAs();

      await userEvent.click(await screen.findByRole("button", { name: ButtonLabel.TRY_AGAIN }));

      expect(await screen.findByText(DashboardText.NOTHING)).toBeInTheDocument();
    });
  });
});
