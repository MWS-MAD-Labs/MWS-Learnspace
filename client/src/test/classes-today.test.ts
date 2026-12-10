import { render, screen, within } from "@testing-library/svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ClassAttendanceState } from "#lib/constants/academic.ts";
import { ApiPath, attendanceOverviewPath } from "#lib/constants/api.ts";
import { ClassText } from "#lib/constants/copy.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { classesMeta, todayByClass, toClassTableRow } from "#lib/utils/academic.ts";
import { CLASS_ID, OTHER_CLASS_ID, mockApi, ok, validAcademicYear, validClass } from "./academic-fixtures.ts";
import { attendanceOverview, overviewClass } from "./attendance-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
vi.mock("$app/navigation", () => ({ goto: vi.fn() }));

const { default: ClassesPage } = await import("../routes/(app)/classes/(overview)/+page.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");

const TODAY = "2026-11-02";
const THIRD = "7c000000-0000-4000-8000-000000000003";
const row = (id: string, totals: Partial<Record<string, number>>, student_count = 4) =>
  overviewClass({ class: { id, name: "Class", grade_name: "Grade 1" }, student_count, totals: { PRESENT: 0, LATE: 0, SICK: 0, EXCUSED_ABSENCE: 0, UNEXCUSED_ABSENCE: 0, NOT_RECORDED: 0, ...totals } });

describe("today by class", () => {
  it("counts present and late as came, and tells complete, in progress and not started apart", () => {
    const today = todayByClass(attendanceOverview([row("a", { PRESENT: 3, LATE: 1 }), row("b", { PRESENT: 2, SICK: 1, NOT_RECORDED: 1 }), row("c", { NOT_RECORDED: 4 })]));
    expect(today.get("a")).toEqual({ present: 4, state: ClassAttendanceState.COMPLETE });
    expect(today.get("b")).toEqual({ present: 2, state: ClassAttendanceState.IN_PROGRESS });
    expect(today.get("c")).toEqual({ present: 0, state: ClassAttendanceState.NOT_STARTED });
  });

  it("leaves out a class without students", () => {
    expect(todayByClass(attendanceOverview([row("a", {}, 0)])).has("a")).toBe(false);
  });

  it("says the year, the classes and the students, one in the singular", () => {
    const one = toClassTableRow(validClass({ student_count: 1 }), null);
    expect(classesMeta("2026/2027", [one])).toBe("2026/2027 · 1 class · 1 student");
    expect(classesMeta(null, [one, { ...one, id: "x", studentCount: 20 }])).toBe("2 classes · 21 students");
  });
});

describe("/classes today", () => {
  afterEach(() => {
    session.user = null;
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  const routes = (overview: ReturnType<typeof attendanceOverview>) => ({
    [ApiPath.ACADEMIC_YEARS]: [ok([validAcademicYear({ id: validClass().academic_year_id })])],
    [ApiPath.MY_SUPPORT_STUDENTS]: [ok([])],
    [ApiPath.MY_TEACHING_ASSIGNMENTS]: [ok([])],
    [ApiPath.CLASSES]: [ok([validClass({ student_count: 4 }), validClass({ id: OTHER_CLASS_ID, name: "Grade 1 Beta", student_count: 4 }), validClass({ id: THIRD, name: "Grade 1 Gamma", student_count: 4 })])],
    [attendanceOverviewPath(TODAY, TODAY)]: [ok(overview)],
  });

  const renderAs = (permissions: string[]) => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(`${TODAY}T03:00:00Z`));
    session.user = validMe({ permissions });
    render(ClassesPage);
  };

  it("adds who came today and where the attendance stands, for those who read every class", async () => {
    mockApi(routes(attendanceOverview([row(CLASS_ID, { PRESENT: 4 }), row(OTHER_CLASS_ID, { PRESENT: 1, NOT_RECORDED: 3 }), row(THIRD, { NOT_RECORDED: 4 })], { school_days: 1 })));
    renderAs([Permission.USE, Permission.ATTENDANCE_READ]);

    const table = await screen.findByRole("table", { name: ClassText.ALL_CLASSES });
    await within(table).findByRole("columnheader", { name: "Present Today" });
    const cells = (name: string) => within(within(table).getByRole("link", { name }).closest("tr") as HTMLElement).getAllByRole("cell").map((cell) => cell.textContent?.trim()).slice(-2);
    expect(cells("Grade 1 Alpha")).toEqual(["4", "Complete"]);
    expect(cells("Grade 1 Beta")).toEqual(["1", "In Progress"]);
    expect(cells("Grade 1 Gamma")).toEqual([ClassText.EMPTY_VALUE, "Not Started"]);
    expect(screen.getByText("2026/2027 · 3 classes · 12 students")).toBeInTheDocument();
  });

  it("leaves today out when school is closed", async () => {
    mockApi(routes(attendanceOverview([], { school_days: 0 })));
    renderAs([Permission.USE, Permission.ATTENDANCE_READ]);

    const table = await screen.findByRole("table", { name: ClassText.ALL_CLASSES });
    expect(within(table).queryByRole("columnheader", { name: "Present Today" })).toBeNull();
  });

  it("leaves today out for someone who reads every class but not attendance", async () => {
    const fetch = mockApi(routes(attendanceOverview([], { school_days: 1 })));
    renderAs([Permission.USE, Permission.STUDENTS_READ_ALL]);

    await screen.findByRole("table", { name: ClassText.ALL_CLASSES });
    expect(fetch.mock.calls.map(([url]) => String(url)).some((url) => url.includes("/overview"))).toBe(false);
  });
});
