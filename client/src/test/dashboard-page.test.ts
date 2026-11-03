import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TeacherRole } from "#lib/constants/academic.ts";
import { ApiPath, attendanceOverviewPath, classAttendancePath } from "#lib/constants/api.ts";
import { AttendanceStatus } from "#lib/constants/attendance.ts";
import { ButtonLabel, ClassText, DashboardText } from "#lib/constants/copy.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { Route, classAttendanceRoute } from "#lib/constants/routes.ts";
import { CLASS_ID, OTHER_CLASS_ID, mockApi, ok, validAcademicYear, validAssignment, validSupportedStudent } from "./academic-fixtures.ts";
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

  describe("the school today", () => {
    const OVERVIEW = attendanceOverviewPath(TODAY, TODAY);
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

    it("shows how many classes are complete and lists the ones still to submit, the most left first, with links to them", async () => {
      mockApi(routes({ [OVERVIEW]: [ok(attendanceOverview([klass("Class A", 4, 1, A), klass("Class B", 4, 3, B), klass("Class C", 4, 0, C)]))] }));
      renderAs(MANAGER);

      const section = (await screen.findByRole("heading", { name: DashboardText.SCHOOL })).closest("section")!;

      expect(within(section).getByText(`1 ${DashboardText.OF} 3`)).toBeInTheDocument();
      const links = within(section).getAllByRole("link");
      expect(links.map((link) => link.textContent)).toEqual(["Class B", "Class A", DashboardText.VIEW_ALL]);
      expect(links[0]).toHaveAttribute("href", classAttendanceRoute(B, TODAY));
      expect(links.at(-1)).toHaveAttribute("href", Route.CLASSES_ANALYTICS);
    });

    it("says every class has submitted when none is left", async () => {
      mockApi(routes({ [OVERVIEW]: [ok(attendanceOverview([klass("Class A", 4, 0, A), klass("Class B", 3, 0, B)]))] }));
      renderAs(MANAGER);

      expect(await screen.findByText(DashboardText.EVERY_CLASS_DONE)).toBeInTheDocument();
      expect(screen.queryByText(DashboardText.STILL_TO_SUBMIT)).toBeNull();
    });

    it("says how many more classes are not listed", async () => {
      const many = Array.from({ length: 11 }, (_, index) => klass(`Class ${String(index).padStart(2, "0")}`, 4, 2, `7c1e0000-0000-4000-8000-0000000001${String(index).padStart(2, "0")}`));
      mockApi(routes({ [OVERVIEW]: [ok(attendanceOverview(many))] }));
      renderAs(MANAGER);

      expect(await screen.findByText(`3 ${DashboardText.MORE}`)).toBeInTheDocument();
    });

    it("is not asked for, nor shown, to someone who may not see every class", async () => {
      const fetch = mockApi(routes({ [ApiPath.MY_TEACHING_ASSIGNMENTS]: [ok([homeroom])], [classAttendancePath(CLASS_ID, TODAY)]: [ok(attendanceDay([record()]))] }));
      renderAs(TEACHER);
      await screen.findByRole("table", { name: DashboardText.MY_CLASSES_CAPTION });

      expect(screen.queryByRole("heading", { name: DashboardText.SCHOOL })).toBeNull();
      expect(requested(fetch, "/overview")).toEqual([]);
    });

    it("says it could not be loaded, and keeps the user's own classes", async () => {
      mockApi(
        routes({
          [ApiPath.MY_TEACHING_ASSIGNMENTS]: [ok([homeroom])],
          [classAttendancePath(CLASS_ID, TODAY)]: [ok(attendanceDay([record()]))],
          [OVERVIEW]: [{ status: 500, body: {} }],
        }),
      );
      renderAs(MANAGER);

      const section = (await screen.findByRole("heading", { name: DashboardText.SCHOOL })).closest("section")!;
      expect(within(section).getByText(DashboardText.FAILED)).toBeInTheDocument();
      expect(rows()).toHaveLength(1);
    });

    it("shows both sections to someone who teaches and may see every class", async () => {
      mockApi(
        routes({
          [ApiPath.MY_TEACHING_ASSIGNMENTS]: [ok([homeroom])],
          [classAttendancePath(CLASS_ID, TODAY)]: [ok(attendanceDay([record()]))],
          [OVERVIEW]: [ok(attendanceOverview([klass("Class A", 4, 1, A)]))],
        }),
      );
      renderAs(MANAGER);

      expect(await screen.findByRole("heading", { name: DashboardText.MY_CLASSES })).toBeInTheDocument();
      expect(await screen.findByRole("heading", { name: DashboardText.SCHOOL })).toBeInTheDocument();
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
