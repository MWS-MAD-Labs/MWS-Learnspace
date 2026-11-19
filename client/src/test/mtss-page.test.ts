import { render, screen, within } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TeacherRole } from "#lib/constants/academic.ts";
import { ApiPath, mtssStudentsPath } from "#lib/constants/api.ts";
import { ClassText, RosterText } from "#lib/constants/copy.ts";
import { Permission } from "#lib/constants/permissions.ts";
import { Route, classRoute } from "#lib/constants/routes.ts";
import { CLASS_ID, OTHER_CLASS_ID, mockApi, ok, validAcademicYear, validAssignment, validClass } from "./academic-fixtures.ts";
import { validMe } from "./auth-fixtures.ts";
import { paging, rosterStudent } from "./roster-fixtures.ts";

vi.mock("$app/env/public", () => ({ PUBLIC_HUB_BASE_URL: "http://hub.test" }));
const goto = vi.fn();
vi.mock("$app/navigation", () => ({ goto: (...args: unknown[]) => goto(...args) }));

const { default: MtssPage } = await import("../routes/(app)/mtss/+page.svelte");
const { session } = await import("#lib/stores/session.svelte.ts");

const READER = [Permission.USE, Permission.MTSS_READ];
const MANAGER = [...READER, Permission.MTSS_MANAGE];
const TODAY = "2026-11-16";

const list = (items: unknown[], size = 10) => ok({ items, paging: paging(items.length, 1, size) });
// The parameters in the order the store writes them: class_id, search, gender, status, sort, order, page, size.
const ORDER = ["class_id", "search", "gender", "status", "sort", "order", "page", "size"] as const;
const studentsOf = (params: Partial<Record<(typeof ORDER)[number], string>> = {}) => {
  const all: Partial<Record<(typeof ORDER)[number], string>> = { status: "ACTIVE", page: "1", size: "10", ...params };
  return mtssStudentsPath(Object.fromEntries(ORDER.filter((key) => all[key] !== undefined).map((key) => [key, all[key]!])));
};
const urls = (fetch: ReturnType<typeof vi.fn>) => (fetch.mock.calls as unknown as [unknown][]).map(([url]) => String(url));
const rows = (name: string) => within(screen.getByRole("table", { name })).getAllByRole("row").slice(1);
const cellsOf = (row: HTMLElement) => within(row).getAllByRole("cell").map((cell) => cell.textContent?.trim());
const heads = (name: string) => within(screen.getByRole("table", { name })).getAllByRole("columnheader").map((head) => head.textContent?.trim());

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(`${TODAY}T03:00:00Z`));
});

afterEach(() => {
  session.user = null;
  goto.mockReset();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("/mtss for a teacher", () => {
  const taught = (...classes: { id: string; name: string }[]) => ok(classes.map((klass) => validAssignment({ role: TeacherRole.HOMEROOM, subject: null, class: { ...validAssignment().class, id: klass.id, name: klass.name } })));
  const open = (routes: Parameters<typeof mockApi>[0] = {}, permissions = READER) => {
    const fetch = mockApi({
      [ApiPath.MY_TEACHING_ASSIGNMENTS]: [taught({ id: CLASS_ID, name: "Class 3A" })],
      [studentsOf({ class_id: CLASS_ID })]: [list([rosterStudent()])],
      ...routes,
    });
    session.user = validMe({ permissions });
    render(MtssPage);
    return fetch;
  };

  it("opens on the students of the class with the same fields as the class page, and Duration", async () => {
    open({ [studentsOf({ class_id: CLASS_ID })]: [list([rosterStudent({ open_since: "2026-11-14T02:00:00.000Z" })])] });

    await screen.findByRole("table", { name: RosterText.STUDENTS_CAPTION });
    expect(heads(RosterText.STUDENTS_CAPTION)).toEqual(["Full Name", "NIS", "Grade", "Gender", "Status", "SE Teacher", "Duration"]);
    expect(cellsOf(rows(RosterText.STUDENTS_CAPTION)[0]!)).toEqual(["Ana Putri", "2401", "Grade 3", "Female", "Active", "Sari Dewi", "2 days"]);
    expect(screen.queryByRole("tab")).not.toBeInTheDocument();
    expect(screen.queryByLabelText(RosterText.CLASS_FILTER)).not.toBeInTheDocument();
  });

  it("asks once for the students of the only class, not for all of them first", async () => {
    const fetch = open();
    await screen.findByRole("table", { name: RosterText.STUDENTS_CAPTION });

    expect(urls(fetch).filter((url) => url.includes("/api/mtss/students"))).toEqual([studentsOf({ class_id: CLASS_ID })]);
  });

  it("lets a teacher of several classes pick one", async () => {
    const fetch = open({
      [ApiPath.MY_TEACHING_ASSIGNMENTS]: [taught({ id: CLASS_ID, name: "Class 3A" }, { id: OTHER_CLASS_ID, name: "Class 3B" })],
      [studentsOf()]: [list([rosterStudent()])],
      [studentsOf({ class_id: OTHER_CLASS_ID })]: [list([rosterStudent({ full_name: "Citra" })])],
    });
    await screen.findByRole("table", { name: RosterText.STUDENTS_CAPTION });
    expect(urls(fetch)).toContain(studentsOf());

    await userEvent.click(screen.getByRole("button", { name: new RegExp(RosterText.CLASS_FILTER) }));
    await userEvent.click(screen.getByRole("option", { name: "Class 3B" }));

    expect(await screen.findByText("Citra")).toBeInTheDocument();
    expect(urls(fetch)).toContain(studentsOf({ class_id: OTHER_CLASS_ID }));
  });

  it("lists only the supported students for a special education teacher with no class, and no class filter", async () => {
    const fetch = open({
      [ApiPath.MY_TEACHING_ASSIGNMENTS]: [ok([])],
      [studentsOf()]: [list([rosterStudent({ se_teachers: [{ person_id: "p-me", name: "Me", is_you: true }] })])],
    });

    await screen.findByRole("table", { name: RosterText.STUDENTS_CAPTION });
    expect(cellsOf(rows(RosterText.STUDENTS_CAPTION)[0]!)[5]).toBe("You");
    expect(screen.queryByLabelText(RosterText.CLASS_FILTER)).not.toBeInTheDocument();
    expect(urls(fetch).some((url) => url.includes("class_id"))).toBe(false);
  });

  it("says there is no student when there is none", async () => {
    open({ [studentsOf({ class_id: CLASS_ID })]: [list([])] });

    expect(await screen.findByText(RosterText.EMPTY_STUDENTS_TITLE)).toBeInTheDocument();
  });
});

describe("/mtss for a manager", () => {
  const open = (routes: Parameters<typeof mockApi>[0] = {}) => {
    const fetch = mockApi({
      [ApiPath.ACADEMIC_YEARS]: [ok([validAcademicYear({ id: validClass().academic_year_id })])],
      [ApiPath.MY_TEACHING_ASSIGNMENTS]: [ok([])],
      [ApiPath.MY_SUPPORT_STUDENTS]: [ok([])],
      [ApiPath.CLASSES]: [ok([validClass({ student_count: 24, homeroom: [{ person_id: "p-home", name: "Budi Hartono" }] })])],
      ...routes,
    });
    session.user = validMe({ permissions: MANAGER });
    render(MtssPage);
    return fetch;
  };

  it("opens on the same list of classes as the classes page, with students and homeroom, each class a link to its page", async () => {
    const fetch = open();

    await screen.findByRole("table", { name: ClassText.ALL_CLASSES });
    expect(heads(ClassText.ALL_CLASSES)).toEqual(expect.arrayContaining(["Class", "Grade", "Students", "Homeroom"]));
    const cells = cellsOf(rows(ClassText.ALL_CLASSES)[0]!);
    expect(cells).toEqual(expect.arrayContaining(["24", "Budi Hartono"]));
    expect(screen.getByRole("link", { name: "Grade 1 Alpha" })).toHaveAttribute("href", classRoute(CLASS_ID));
    expect(urls(fetch).some((url) => url.includes("/api/mtss/students"))).toBe(false);
    expect(screen.queryByRole("table", { name: RosterText.STUDENTS_CAPTION })).not.toBeInTheDocument();
  });

  it("shows several homeroom teachers as a count that opens a list", async () => {
    open({ [ApiPath.CLASSES]: [ok([validClass({ homeroom: [{ person_id: "a", name: "Ayu" }, { person_id: "b", name: "Bayu" }] })])] });

    await userEvent.click(await screen.findByRole("button", { name: /2 teachers/ }));

    expect(await screen.findByText("Bayu")).toBeInTheDocument();
  });
});

describe("/mtss for someone who may not read MTSS", () => {
  it("goes home and asks for nothing", () => {
    const fetch = mockApi({});
    session.user = validMe({ permissions: [Permission.USE] });
    render(MtssPage);

    expect(goto).toHaveBeenCalledWith(Route.HOME, { replaceState: true });
    expect(fetch).not.toHaveBeenCalled();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });
});
